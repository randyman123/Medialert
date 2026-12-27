import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { App } from 'supertest/types';
import { DataSource, In, MoreThanOrEqual } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';
import { SeedService } from './../src/seed/seed.service';
import { AgendaDemoService } from './../src/seed/agenda-demo.service';
import { BloqueHorario } from './../src/bloques-horarios/entities/bloques-horario.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { Reserva } from './../src/reservas/entities/reserva.entity';
import { Usuario } from './../src/usuarios/entities/usuario.entity';
import { fijarVariableEntorno } from './fijar-variable-entorno';

// Los médicos que crea el seed (DEMO_SPECIALTIES en seed.service.ts).
const MEDICOS_DEMO = [
  'Dr. Demo MediAlert',
  'Dra. Catalina Rojas',
  'Dr. Matías González',
  'Dra. Valentina Herrera',
  'Dr. Nicolás Fuentes',
  'Dra. Antonia Morales',
];

const DIAS_VENTANA = 14;
const BLOQUES_POR_DIA = 12;

// test/e2e-env.ts fija TZ=America/Santiago: las horas locales son de Chile.
// Se usa el "hoy" real (decisión de la 06a). Si una corrida cruza la
// medianoche de Chile, el test y el backend pueden calcular "mañana" distinto
// y fallar esa vez: volver a correrlo. No se simula la fecha a propósito.
const inicioDelDia = (diasDesdeHoy: number) => {
  const fecha = new Date();
  fecha.setHours(0, 0, 0, 0);
  fecha.setDate(fecha.getDate() + diasDesdeHoy);
  return fecha;
};

const claveDia = (fecha: Date) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;

describe('Agenda demo: se renueva sola (e2e, historia 06)', () => {
  const renovacionOriginal = process.env.AGENDA_RENOVACION_ENABLED;
  const apps: INestApplication<App>[] = [];

  async function arrancarApp(renovacion: string | undefined) {
    fijarVariableEntorno('AGENDA_RENOVACION_ENABLED', renovacion);
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = moduleFixture.createNestApplication<INestApplication<App>>();
    configurarApp(app);
    await app.init();
    apps.push(app);
    return app;
  }

  // Cerrar la app espera a que termine la renovación (decisión b de la 06a).
  async function cerrarApp(app: INestApplication<App>) {
    await app.close();
    apps.splice(apps.indexOf(app), 1);
  }

  const medicosDemo = (ds: DataSource) =>
    ds.getRepository(Medico).find({
      where: { nombreCompleto: In(MEDICOS_DEMO) },
    });

  // Demo creada por el seed, pero con horarios solo hasta mañana: se borran
  // los bloques libres desde pasado mañana (los reservados se quedan).
  async function prepararAgendaCorta() {
    const app = await arrancarApp('false');
    const ds = app.get(DataSource);
    await app.get(SeedService).ejecutarSeedBase();

    const medicos = await medicosDemo(ds);
    const bloques = await ds.getRepository(BloqueHorario).find({
      where: {
        medico: { id: In(medicos.map((medico) => medico.id)) },
        inicio: MoreThanOrEqual(inicioDelDia(2)),
      },
    });
    const reservas = await ds.getRepository(Reserva).find({
      where: {
        bloqueHorario: { id: In(bloques.map((bloque) => bloque.id)) },
      },
    });
    const reservados = new Set(
      reservas.map((reserva) => reserva.bloqueHorario.id),
    );
    const libres = bloques.filter((bloque) => !reservados.has(bloque.id));
    await ds
      .getRepository(BloqueHorario)
      .delete(libres.map((bloque) => bloque.id));

    const quedan = await contarBloquesDemo(ds);
    await cerrarApp(app);
    return quedan;
  }

  // Base compartida: otros e2e pueden haber creado la demo. Se borra
  // (reservas → bloques → médicos); el seed la vuelve a crear si otro la usa.
  async function borrarDemo(ds: DataSource) {
    const idsMedicos = (await medicosDemo(ds)).map((medico) => medico.id);
    if (idsMedicos.length === 0) {
      return;
    }
    const reservas = await ds.getRepository(Reserva).find({
      where: { medico: { id: In(idsMedicos) } },
    });
    await ds
      .getRepository(Reserva)
      .delete(reservas.map((reserva) => reserva.id));
    await ds
      .getRepository(BloqueHorario)
      .delete({ medico: { id: In(idsMedicos) } });
    await ds.getRepository(Medico).delete(idsMedicos);
  }

  async function contarBloquesDemo(ds: DataSource) {
    const medicos = await medicosDemo(ds);
    return ds.getRepository(BloqueHorario).count({
      where: { medico: { id: In(medicos.map((medico) => medico.id)) } },
    });
  }

  // Bloques de cada médico demo en la ventana (desde mañana y por 14 días).
  async function bloquesEnVentana(ds: DataSource) {
    const medicos = await medicosDemo(ds);
    const resultado = new Map<string, BloqueHorario[]>();
    for (const medico of medicos) {
      const bloques = await ds.getRepository(BloqueHorario).find({
        where: {
          medico: { id: medico.id },
          inicio: MoreThanOrEqual(inicioDelDia(1)),
        },
        order: { inicio: 'ASC' },
      });
      resultado.set(
        medico.nombreCompleto,
        bloques.filter(
          (bloque) => bloque.inicio < inicioDelDia(1 + DIAS_VENTANA),
        ),
      );
    }
    return resultado;
  }

  // Cada médico demo con 14 × 12 horarios en la ventana y ninguno repetido.
  async function esperarAgendaCompletaSinRepetidos(ds: DataSource) {
    const porMedico = await bloquesEnVentana(ds);
    expect([...porMedico.keys()].sort()).toEqual([...MEDICOS_DEMO].sort());
    for (const [nombre, bloques] of porMedico) {
      const claves = bloques.map(
        (bloque) => `${bloque.inicio.toISOString()}|${bloque.modalidad}`,
      );
      expect({
        nombre,
        total: bloques.length,
        distintos: new Set(claves).size,
      }).toEqual({
        nombre,
        total: DIAS_VENTANA * BLOQUES_POR_DIA,
        distintos: DIAS_VENTANA * BLOQUES_POR_DIA,
      });
    }
  }

  afterEach(async () => {
    for (const app of [...apps]) {
      await cerrarApp(app);
    }
    fijarVariableEntorno('AGENDA_RENOVACION_ENABLED', renovacionOriginal);
  });

  it('con la agenda demo solo hasta mañana, al arrancar cada médico demo queda con 12 horarios por día en los 14 días desde mañana', async () => {
    await prepararAgendaCorta();

    await cerrarApp(await arrancarApp('true'));

    const app = await arrancarApp('false');
    const porMedico = await bloquesEnVentana(app.get(DataSource));

    expect([...porMedico.keys()].sort()).toEqual([...MEDICOS_DEMO].sort());
    const diasEsperados = Array.from({ length: DIAS_VENTANA }, (_, i) =>
      claveDia(inicioDelDia(1 + i)),
    );
    for (const [nombre, bloques] of porMedico) {
      const porDia = new Map<string, number>();
      for (const bloque of bloques) {
        const dia = claveDia(bloque.inicio);
        porDia.set(dia, (porDia.get(dia) ?? 0) + 1);
      }
      expect({ nombre, dias: [...porDia.keys()] }).toEqual({
        nombre,
        dias: diasEsperados,
      });
      expect({ nombre, porDia: [...new Set(porDia.values())] }).toEqual({
        nombre,
        porDia: [BLOQUES_POR_DIA],
      });
    }
  }, 60_000);

  it('con AGENDA_RENOVACION_ENABLED=false, al arrancar no se crea ningún horario', async () => {
    const antes = await prepararAgendaCorta();

    await cerrarApp(await arrancarApp('false'));

    const app = await arrancarApp('false');
    expect(await contarBloquesDemo(app.get(DataSource))).toBe(antes);
  }, 60_000);

  it('sin AGENDA_RENOVACION_ENABLED definida (como en producción), al arrancar se completa la agenda', async () => {
    await prepararAgendaCorta();

    await cerrarApp(await arrancarApp(undefined));

    const app = await arrancarApp('false');
    const porMedico = await bloquesEnVentana(app.get(DataSource));
    for (const [nombre, bloques] of porMedico) {
      expect({ nombre, total: bloques.length }).toEqual({
        nombre,
        total: DIAS_VENTANA * BLOQUES_POR_DIA,
      });
    }
  }, 60_000);

  it('los horarios creados al arrancar van de 09:00 a 16:30 hora de Chile cada día', async () => {
    await prepararAgendaCorta();

    await cerrarApp(await arrancarApp('true'));

    const app = await arrancarApp('false');
    const porMedico = await bloquesEnVentana(app.get(DataSource));
    const hora = (fecha: Date) =>
      `${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}`;

    for (const [nombre, bloques] of porMedico) {
      const porDia = new Map<string, string[]>();
      for (const bloque of bloques) {
        const dia = claveDia(bloque.inicio);
        porDia.set(dia, [...(porDia.get(dia) ?? []), hora(bloque.inicio)]);
      }
      for (const [dia, horas] of porDia) {
        expect({
          nombre,
          dia,
          primera: horas[0],
          ultima: horas.at(-1),
        }).toEqual({ nombre, dia, primera: '09:00', ultima: '16:30' });
      }
    }
  }, 60_000);

  it('al arrancar dos veces no aparecen horarios repetidos', async () => {
    await prepararAgendaCorta();

    await cerrarApp(await arrancarApp('true'));
    await cerrarApp(await arrancarApp('true'));

    const app = await arrancarApp('false');
    await esperarAgendaCompletaSinRepetidos(app.get(DataSource));
  }, 60_000);

  it('los horarios reservados siguen reservados y no aparece otro horario a la misma hora', async () => {
    await prepararAgendaCorta();

    const lectura = await arrancarApp('false');
    const medicos = await medicosDemo(lectura.get(DataSource));
    const reservados = await lectura
      .get(DataSource)
      .getRepository(BloqueHorario)
      .find({
        where: {
          medico: { id: In(medicos.map((medico) => medico.id)) },
          inicio: MoreThanOrEqual(inicioDelDia(1)),
          estado: 'RESERVADO',
        },
        relations: { medico: true },
      });
    await cerrarApp(lectura);
    // Las 4 reservas demo del seed caen dentro de la ventana.
    expect(reservados).toHaveLength(4);

    await cerrarApp(await arrancarApp('true'));

    const app = await arrancarApp('false');
    const repo = app.get(DataSource).getRepository(BloqueHorario);
    for (const reservado of reservados) {
      const mismaHora = await repo.find({
        where: {
          medico: { id: reservado.medico.id },
          inicio: reservado.inicio,
          modalidad: reservado.modalidad,
        },
      });
      expect(
        mismaHora.map((bloque) => ({ id: bloque.id, estado: bloque.estado })),
      ).toEqual([{ id: reservado.id, estado: 'RESERVADO' }]);
    }
  }, 60_000);

  it('sin médicos demo (base sin bootstrap), al arrancar no se crean médicos, usuarios ni horarios', async () => {
    const preparacion = await arrancarApp('false');
    const ds = preparacion.get(DataSource);
    await borrarDemo(ds);
    const contar = async (dataSource: DataSource) => ({
      medicos: await dataSource.getRepository(Medico).count(),
      usuarios: await dataSource.getRepository(Usuario).count(),
      bloques: await dataSource.getRepository(BloqueHorario).count(),
    });
    const antes = await contar(ds);
    await cerrarApp(preparacion);

    await cerrarApp(await arrancarApp('true'));

    const app = await arrancarApp('false');
    expect(await contar(app.get(DataSource))).toEqual(antes);
  }, 60_000);

  it('el seed sigue respondiendo los mismos números de la agenda demo (primera vez y repetido)', async () => {
    const app = await arrancarApp('false');
    await borrarDemo(app.get(DataSource));
    const seed = app.get(SeedService);

    const primera = await seed.ejecutarSeedBase();
    const repetido = await seed.ejecutarSeedBase();

    const comunes = {
      especialidades: 5,
      medicos: 6,
      diasGenerados: 14,
      bloquesPorDiaPorMedico: 12,
    };
    // Caracterización (decisión del 2026-12-27): la primera vez el seed cuenta
    // los disponibles ANTES de crear las 4 reservas demo, así que responde
    // 1008/672/336 en vez de 1004/670/334. Es un error anotado en el backlog.
    expect(primera.demo).toEqual({
      ...comunes,
      bloquesDisponibles: 1008,
      bloquesPresencialesDisponibles: 672,
      bloquesTelemedicinaDisponibles: 336,
      bloquesCreados: 1008,
      bloquesExistentesReutilizados: 0,
      reservasDemoCreadas: 4,
      reservasDemoExistentes: 0,
    });
    expect(repetido.demo).toEqual({
      ...comunes,
      bloquesDisponibles: 1004,
      bloquesPresencialesDisponibles: 670,
      bloquesTelemedicinaDisponibles: 334,
      bloquesCreados: 0,
      bloquesExistentesReutilizados: 1008,
      reservasDemoCreadas: 0,
      reservasDemoExistentes: 4,
    });
  }, 60_000);

  describe('tarea diaria y candado (historia 06b)', () => {
    it('dos renovaciones pedidas a la vez comparten la misma promesa y no repiten horarios', async () => {
      await prepararAgendaCorta();
      const app = await arrancarApp('false');
      const agenda = app.get(AgendaDemoService);

      const primera = agenda.renovarAgendaDemo();
      const segunda = agenda.renovarAgendaDemo();
      await Promise.all([primera, segunda]);

      await esperarAgendaCompletaSinRepetidos(app.get(DataSource));
      expect(segunda).toBe(primera);
    }, 60_000);

    it('la tarea diaria completa los 14 días desde mañana aunque la app siga despierta', async () => {
      const app = await arrancarApp('true');
      const agenda = app.get(AgendaDemoService);
      // Por el candado, esto devuelve la renovación del arranque: se espera.
      await agenda.renovarAgendaDemo();
      // Pasan los días con la app despierta: la agenda queda corta otra vez.
      await prepararAgendaCorta();

      await agenda.renovarAgendaDiaria();

      await esperarAgendaCompletaSinRepetidos(app.get(DataSource));
    }, 60_000);

    it('si la tarea diaria llega mientras corre la renovación del arranque, no se repiten horarios', async () => {
      await prepararAgendaCorta();

      const cruzada = await arrancarApp('true');
      // Sin esperar: la renovación del arranque sigue en curso.
      await cruzada.get(AgendaDemoService).renovarAgendaDiaria();
      await cerrarApp(cruzada);

      const app = await arrancarApp('false');
      await esperarAgendaCompletaSinRepetidos(app.get(DataSource));
    }, 60_000);

    it('la tarea diaria corrida dos veces el mismo día no repite horarios', async () => {
      const app = await arrancarApp('true');
      const agenda = app.get(AgendaDemoService);
      await agenda.renovarAgendaDemo();
      await prepararAgendaCorta();

      await agenda.renovarAgendaDiaria();
      await agenda.renovarAgendaDiaria();

      await esperarAgendaCompletaSinRepetidos(app.get(DataSource));
    }, 60_000);

    // 03:15 y no a medianoche: en Chile el cambio de horario es a las 00:00.
    it('la tarea diaria está programada a las 03:15 hora de Chile', async () => {
      const app = await arrancarApp('false');

      const tarea = app
        .get(SchedulerRegistry)
        .getCronJob('renovar-agenda-demo');

      expect({
        expresion: tarea.cronTime.source,
        zona: tarea.cronTime.timeZone,
      }).toEqual({ expresion: '15 3 * * *', zona: 'America/Santiago' });
    });

    it('con AGENDA_RENOVACION_ENABLED=false, la tarea diaria no crea ningún horario', async () => {
      const antes = await prepararAgendaCorta();
      const app = await arrancarApp('false');

      await app.get(AgendaDemoService).renovarAgendaDiaria();

      expect(await contarBloquesDemo(app.get(DataSource))).toBe(antes);
    }, 60_000);

    // Hallazgo 1 del code review: el seed no debe saltarse el candado.
    it('si el seed corre mientras la renovación está en curso, no se repiten horarios', async () => {
      await prepararAgendaCorta();
      const app = await arrancarApp('false');

      await Promise.all([
        app.get(AgendaDemoService).renovarAgendaDemo(),
        app.get(SeedService).ejecutarSeedBase(),
      ]);

      await esperarAgendaCompletaSinRepetidos(app.get(DataSource));
    }, 60_000);
  });

  // Historia 06d: el proceso puede correr en otra zona (lo del bootstrap del
  // 26-12). Node cambia de zona al cambiar process.env.TZ en ejecución.
  describe('proceso en UTC (historia 06d)', () => {
    const zonaOriginal = process.env.TZ;

    afterEach(() => {
      fijarVariableEntorno('TZ', zonaOriginal);
    });

    it('con TZ=UTC, el seed igual crea sus 4 reservas demo', async () => {
      fijarVariableEntorno('TZ', 'UTC');
      const app = await arrancarApp('false');
      await borrarDemo(app.get(DataSource));

      const respuesta = await app.get(SeedService).ejecutarSeedBase();

      expect(respuesta.demo.reservasDemoCreadas).toBe(4);
    }, 60_000);
  });
});
