import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';
import { BloqueHorario } from './../src/bloques-horarios/entities/bloques-horario.entity';
import { CentroMedico } from './../src/centros-medicos/entities/centro-medico.entity';
import { Especialidad } from './../src/especialidades/entities/especialidad.entity';
import { Medico } from './../src/medicos/entities/medico.entity';

// test/e2e-env.ts fija TZ=America/Santiago: las horas sin zona son de Chile.
describe('Fechas guardadas en UTC (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let centro: CentroMedico;
  let especialidad: Especialidad;
  let medico: Medico;
  const bloques: BloqueHorario[] = [];

  const crearBloque = async (inicio: string, fin: string) => {
    const bloque = await ds.getRepository(BloqueHorario).save({
      medico,
      inicio: new Date(inicio),
      fin: new Date(fin),
      estado: 'DISPONIBLE',
    });
    bloques.push(bloque);
    return bloque;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    ds = app.get(DataSource);
    centro = await ds.getRepository(CentroMedico).save({
      nombre: 'Centro Fechas 05f',
      direccion: 'Calle Falsa 505',
    });
    especialidad = await ds.getRepository(Especialidad).save({
      nombre: 'Especialidad Fechas 05f',
    });
    medico = await ds.getRepository(Medico).save({
      nombreCompleto: 'Médico Fechas 05f',
      centroMedico: centro,
      especialidades: [especialidad],
    });
  });

  afterAll(async () => {
    await ds
      .getRepository(BloqueHorario)
      .delete(bloques.map((bloque) => bloque.id));
    await ds.getRepository(Medico).delete(medico.id);
    await ds.getRepository(Especialidad).delete(especialidad.id);
    await ds.getRepository(CentroMedico).delete(centro.id);
    await app.close();
  });

  it('GET /bloques-horarios con hasta = el fin de un bloque creado a las 09:00 de Chile incluye ese bloque', async () => {
    const bloque = await crearBloque(
      '2030-01-15T09:00:00',
      '2030-01-15T09:30:00',
    );

    const respuesta = await request(app.getHttpServer()).get(
      `/bloques-horarios?medicoId=${medico.id}&desde=2030-01-15T09:00:00&hasta=2030-01-15T09:30:00`,
    );

    expect(respuesta.status).toBe(200);
    const ids = (respuesta.body as { datos: { id: number }[] }).datos.map(
      (item) => item.id,
    );
    expect(ids).toEqual([bloque.id]);
  });

  it('GET /especialidades/:id/fechas-disponibles muestra el día correcto para un bloque a las 22:00 de Chile', async () => {
    await crearBloque('2030-01-20T22:00:00', '2030-01-20T22:30:00');

    const respuesta = await request(app.getHttpServer()).get(
      `/especialidades/${especialidad.id}/fechas-disponibles`,
    );

    expect(respuesta.status).toBe(200);
    const dias = (respuesta.body as { fechas: string[] }).fechas.map((fecha) =>
      String(fecha).slice(0, 10),
    );
    expect(dias).toContain('2030-01-20');
    expect(dias).not.toContain('2030-01-21');
  });
});
