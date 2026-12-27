import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { DataSource, In } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';
import { SeedService } from './../src/seed/seed.service';
import { BloqueHorario } from './../src/bloques-horarios/entities/bloques-horario.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { Reserva } from './../src/reservas/entities/reserva.entity';
import { fijarVariableEntorno } from './fijar-variable-entorno';

// Historia 06d: el proceso corre en UTC (lo que pudo pasar con el bootstrap
// del 26-12) y aun así las horas de la demo deben ser las de Chile.
// Corre solo con "npm run test:e2e:utc", que fija TZ=UTC al lanzar Jest:
// dentro de Jest, cambiar process.env.TZ no cambia la zona del proceso.

const MEDICOS_DEMO = [
  'Dr. Demo MediAlert',
  'Dra. Catalina Rojas',
  'Dr. Matías González',
  'Dra. Valentina Herrera',
  'Dr. Nicolás Fuentes',
  'Dra. Antonia Morales',
];

describe('Horas de Chile con el proceso en UTC (e2e, historia 06d)', () => {
  const renovacionOriginal = process.env.AGENDA_RENOVACION_ENABLED;
  const apps: INestApplication<App>[] = [];

  // Si el archivo corre en otra zona, todo falla: así no puede pasar en verde
  // sin probar nada.
  beforeAll(() => {
    const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zona !== 'UTC') {
      throw new Error(
        `Este archivo debe correr con el proceso en UTC (npm run test:e2e:utc); la zona es ${zona}.`,
      );
    }
  });

  async function arrancarApp(renovacion: string) {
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

  async function cerrarApp(app: INestApplication<App>) {
    await app.close();
    apps.splice(apps.indexOf(app), 1);
  }

  const medicosDemo = (ds: DataSource) =>
    ds.getRepository(Medico).find({
      where: { nombreCompleto: In(MEDICOS_DEMO) },
    });

  // Reservas → bloques → médicos demo; el seed los vuelve a crear.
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

  afterEach(async () => {
    for (const app of [...apps]) {
      await cerrarApp(app);
    }
    fijarVariableEntorno('AGENDA_RENOVACION_ENABLED', renovacionOriginal);
  });

  it('con TZ=UTC, al arrancar queda un aviso en el log que nombra America/Santiago', async () => {
    const logFalso = { log: jest.fn(), error: jest.fn(), warn: jest.fn() };
    fijarVariableEntorno('AGENDA_RENOVACION_ENABLED', 'false');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = moduleFixture.createNestApplication<INestApplication<App>>();
    apps.push(app);
    app.useLogger(logFalso);
    configurarApp(app);
    await app.init();

    const avisos = logFalso.warn.mock.calls
      .map((llamada: unknown[]) => String(llamada[0]))
      .filter((mensaje) => mensaje.includes('America/Santiago'));
    expect(avisos).toHaveLength(1);
  });

  // Movido desde agenda-renovacion.e2e-spec.ts: allí cambiaba TZ dentro de
  // Jest y en realidad corría en hora de Chile.
  it('con TZ=UTC, el seed igual crea sus 4 reservas demo', async () => {
    const app = await arrancarApp('false');
    await borrarDemo(app.get(DataSource));

    const respuesta = await app.get(SeedService).ejecutarSeedBase();

    expect(respuesta.demo.reservasDemoCreadas).toBe(4);
  }, 60_000);

  it('con TZ=UTC, la renovación deja 12 horarios por día de 09:00 a 16:30 de Chile, en los 14 días desde el mañana de Chile', async () => {
    // Solo los médicos demo, sin horarios ni reservas: todo lo crea la renovación.
    const preparacion = await arrancarApp('false');
    const dsPreparacion = preparacion.get(DataSource);
    await borrarDemo(dsPreparacion);
    await preparacion.get(SeedService).ejecutarSeedBase();
    const idsMedicos = (await medicosDemo(dsPreparacion)).map(
      (medico) => medico.id,
    );
    await dsPreparacion
      .getRepository(Reserva)
      .delete({ medico: { id: In(idsMedicos) } });
    await dsPreparacion
      .getRepository(BloqueHorario)
      .delete({ medico: { id: In(idsMedicos) } });
    await cerrarApp(preparacion);

    await cerrarApp(await arrancarApp('true'));

    const app = await arrancarApp('false');
    const ds = app.get(DataSource);
    // Las expectativas se calculan con Intl en America/Santiago, sin usar el
    // código que se prueba.
    const diaChile = (fecha: Date) =>
      fecha.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
    const horaChile = (fecha: Date) =>
      fecha.toLocaleTimeString('en-GB', {
        timeZone: 'America/Santiago',
        hour: '2-digit',
        minute: '2-digit',
      });
    const [anio, mes, dia] = diaChile(new Date()).split('-').map(Number);
    const diasEsperados = Array.from({ length: 14 }, (_, i) =>
      new Date(Date.UTC(anio, mes - 1, dia + 1 + i)).toISOString().slice(0, 10),
    );

    for (const medico of await medicosDemo(ds)) {
      const bloques = await ds.getRepository(BloqueHorario).find({
        where: { medico: { id: medico.id } },
        order: { inicio: 'ASC' },
      });
      const porDia = new Map<string, string[]>();
      for (const bloque of bloques) {
        const diaBloque = diaChile(bloque.inicio);
        porDia.set(diaBloque, [
          ...(porDia.get(diaBloque) ?? []),
          horaChile(bloque.inicio),
        ]);
      }
      expect({
        medico: medico.nombreCompleto,
        dias: [...porDia.keys()],
      }).toEqual({ medico: medico.nombreCompleto, dias: diasEsperados });
      for (const [diaBloque, horas] of porDia) {
        expect({
          medico: medico.nombreCompleto,
          dia: diaBloque,
          cantidad: horas.length,
          primera: horas[0],
          ultima: horas.at(-1),
        }).toEqual({
          medico: medico.nombreCompleto,
          dia: diaBloque,
          cantidad: 12,
          primera: '09:00',
          ultima: '16:30',
        });
      }
    }
  }, 60_000);
});
