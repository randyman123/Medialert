import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { CentroMedico } from './../src/centros-medicos/entities/centro-medico.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { BloqueHorario } from './../src/bloques-horarios/entities/bloques-horario.entity';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Agenda: validar medicoId (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let centro: CentroMedico;
  let medico: Medico;
  let bloqueDelDia: BloqueHorario;
  let bloqueDeOtroDia: BloqueHorario;

  const FECHA = '2026-03-16';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    ds = app.get(DataSource);
    centro = await ds.getRepository(CentroMedico).save({
      nombre: 'Centro Agenda 04f',
      direccion: 'Calle Falsa 404',
    });
    medico = await ds.getRepository(Medico).save({
      nombreCompleto: 'Médico Agenda 04f',
      centroMedico: centro,
    });
    // Hora local, igual que el día que arma la agenda.
    bloqueDelDia = await ds.getRepository(BloqueHorario).save({
      medico,
      inicio: new Date(`${FECHA}T10:00:00`),
      fin: new Date(`${FECHA}T10:30:00`),
    });
    bloqueDeOtroDia = await ds.getRepository(BloqueHorario).save({
      medico,
      inicio: new Date('2026-03-17T10:00:00'),
      fin: new Date('2026-03-17T10:30:00'),
    });
  });

  afterAll(async () => {
    await ds
      .getRepository(BloqueHorario)
      .delete([bloqueDelDia.id, bloqueDeOtroDia.id]);
    await ds.getRepository(Medico).delete(medico.id);
    await ds.getRepository(CentroMedico).delete(centro.id);
    await app.close();
  });

  it('con un medicoId válido, GET /agenda responde 200 con el médico (como número), la fecha y solo los bloques de ese día, como hoy', async () => {
    const respuesta = await request(app.getHttpServer()).get(
      `/agenda?medicoId=${medico.id}&fecha=${FECHA}`,
    );

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toMatchObject({
      medicoId: Number(medico.id),
      fecha: FECHA,
      agenda: [{ id: bloqueDelDia.id }],
    });
    expect((respuesta.body as { agenda: unknown[] }).agenda).toHaveLength(1);
  });

  it('GET /agenda?medicoId=abc&fecha=2026-03-16 responde 400', async () => {
    const respuesta = await request(app.getHttpServer()).get(
      '/agenda?medicoId=abc&fecha=2026-03-16',
    );

    expect(respuesta.status).toBe(400);
  });

  it.each([
    ['con medicoId 1.5', '/agenda?medicoId=1.5&fecha=2026-03-16'],
    ['sin medicoId', '/agenda?fecha=2026-03-16'],
  ])('GET /agenda %s responde 400', async (_caso, ruta) => {
    const respuesta = await request(app.getHttpServer()).get(ruta);

    expect(respuesta.status).toBe(400);
  });
});
