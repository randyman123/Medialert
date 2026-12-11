import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { CentroMedico } from './../src/centros-medicos/entities/centro-medico.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { BloqueHorario } from './../src/bloques-horarios/entities/bloques-horario.entity';
import { AppModule } from './../src/app.module';

describe('Catálogo y agenda protegidos (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let centro: CentroMedico;
  let centroDelMedico: CentroMedico;
  let medico: Medico;
  let bloque: BloqueHorario;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    ds = app.get(DataSource);
    centro = await ds.getRepository(CentroMedico).save({
      nombre: 'Centro E2E',
      direccion: 'Calle Falsa 123',
    });
    centroDelMedico = await ds.getRepository(CentroMedico).save({
      nombre: 'Centro del Médico E2E',
      direccion: 'Calle Falsa 456',
    });
    medico = await ds.getRepository(Medico).save({
      nombreCompleto: 'Médico E2E',
      centroMedico: centroDelMedico,
    });
    bloque = await ds.getRepository(BloqueHorario).save({
      medico,
      inicio: new Date('2030-01-01T10:00:00Z'),
      fin: new Date('2030-01-01T10:30:00Z'),
    });
  });

  afterAll(async () => {
    await ds.getRepository(BloqueHorario).delete(bloque.id);
    await ds.getRepository(Medico).delete(medico.id);
    await ds
      .getRepository(CentroMedico)
      .delete([centro.id, centroDelMedico.id]);
    await ds.getRepository(CentroMedico).delete({ nombre: 'Centro Intruso' });
    await app.close();
  });

  it.each<[string, 'post' | 'patch' | 'delete', () => string]>([
    ['POST /centros-medicos', 'post', () => '/centros-medicos'],
    [
      'PATCH /centros-medicos/:id',
      'patch',
      () => `/centros-medicos/${centro.id}`,
    ],
    [
      'DELETE /centros-medicos/:id',
      'delete',
      () => `/centros-medicos/${centro.id}`,
    ],
    [
      'DELETE /bloques-horarios/:id',
      'delete',
      () => `/bloques-horarios/${bloque.id}`,
    ],
  ])(
    'sin sesión, %s responde 401 y el dato queda igual',
    async (_nombre, metodo, ruta) => {
      const res = await request(app.getHttpServer())
        [metodo](ruta())
        .send({ nombre: 'Centro Intruso', direccion: 'Calle Intrusa 999' });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        statusCode: 401,
        message: expect.any(String) as unknown,
        error: 'Unauthorized',
      });

      const repoCentros = ds.getRepository(CentroMedico);
      expect(await repoCentros.findOneBy({ id: centro.id })).toMatchObject({
        nombre: 'Centro E2E',
        direccion: 'Calle Falsa 123',
      });
      expect(await repoCentros.countBy({ nombre: 'Centro Intruso' })).toBe(0);
      expect(
        await ds.getRepository(BloqueHorario).existsBy({ id: bloque.id }),
      ).toBe(true);
    },
  );

  it.each<[string, 'post' | 'patch' | 'delete', () => string]>([
    ['POST /centros-medicos', 'post', () => '/centros-medicos'],
    [
      'PATCH /centros-medicos/:id',
      'patch',
      () => `/centros-medicos/${centro.id}`,
    ],
    [
      'DELETE /centros-medicos/:id',
      'delete',
      () => `/centros-medicos/${centro.id}`,
    ],
    [
      'DELETE /bloques-horarios/:id',
      'delete',
      () => `/bloques-horarios/${bloque.id}`,
    ],
  ])(
    'como PACIENTE, %s responde 403 y el dato queda igual',
    async (_nombre, metodo, ruta) => {
      const tokenPaciente = jwt.sign(
        { sub: 1, rol: 'PACIENTE' },
        process.env.JWT_SECRETO!,
      );

      const res = await request(app.getHttpServer())
        [metodo](ruta())
        .set('Authorization', `Bearer ${tokenPaciente}`)
        .send({ nombre: 'Centro Intruso', direccion: 'Calle Intrusa 999' });

      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        statusCode: 403,
        message: expect.any(String) as unknown,
        error: 'Forbidden',
      });

      const repoCentros = ds.getRepository(CentroMedico);
      expect(await repoCentros.findOneBy({ id: centro.id })).toMatchObject({
        nombre: 'Centro E2E',
        direccion: 'Calle Falsa 123',
      });
      expect(await repoCentros.countBy({ nombre: 'Centro Intruso' })).toBe(0);
      expect(
        await ds.getRepository(BloqueHorario).existsBy({ id: bloque.id }),
      ).toBe(true);
    },
  );

  describe.each(['ADMIN', 'RECEPCION'])('como %s', (rol) => {
    const centrosCreados: number[] = [];
    const medicosCreados: number[] = [];
    const bloquesCreados: number[] = [];

    const token = () => jwt.sign({ sub: 1, rol }, process.env.JWT_SECRETO!);

    const crearCentro = async (nombre: string) => {
      const nuevo = await ds.getRepository(CentroMedico).save({
        nombre,
        direccion: 'Calle Propia 100',
      });
      centrosCreados.push(nuevo.id);
      return nuevo;
    };

    const crearBloque = async () => {
      const centroPropio = await crearCentro(`Centro Médico ${rol}`);
      const medicoPropio = await ds.getRepository(Medico).save({
        nombreCompleto: `Médico ${rol}`,
        centroMedico: centroPropio,
      });
      medicosCreados.push(medicoPropio.id);
      const nuevo = await ds.getRepository(BloqueHorario).save({
        medico: medicoPropio,
        inicio: new Date('2030-02-01T10:00:00Z'),
        fin: new Date('2030-02-01T10:30:00Z'),
      });
      bloquesCreados.push(nuevo.id);
      return nuevo;
    };

    afterAll(async () => {
      if (bloquesCreados.length) {
        await ds.getRepository(BloqueHorario).delete(bloquesCreados);
      }
      if (medicosCreados.length) {
        await ds.getRepository(Medico).delete(medicosCreados);
      }
      if (centrosCreados.length) {
        await ds.getRepository(CentroMedico).delete(centrosCreados);
      }
    });

    it('POST /centros-medicos responde 201 y crea el centro', async () => {
      const res = await request(app.getHttpServer())
        .post('/centros-medicos')
        .set('Authorization', `Bearer ${token()}`)
        .send({ nombre: `Centro Nuevo ${rol}`, direccion: 'Calle Nueva 200' });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        nombre: `Centro Nuevo ${rol}`,
        direccion: 'Calle Nueva 200',
      });
      const { id } = res.body as { id: number };
      centrosCreados.push(id);
      expect(
        await ds.getRepository(CentroMedico).findOneBy({ id }),
      ).toMatchObject({ nombre: `Centro Nuevo ${rol}` });
    });

    it('PATCH /centros-medicos/:id responde 200 y modifica el centro', async () => {
      const propio = await crearCentro(`Centro Antes ${rol}`);

      const res = await request(app.getHttpServer())
        .patch(`/centros-medicos/${propio.id}`)
        .set('Authorization', `Bearer ${token()}`)
        .send({ nombre: `Centro Después ${rol}` });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ nombre: `Centro Después ${rol}` });
      expect(
        await ds.getRepository(CentroMedico).findOneBy({ id: propio.id }),
      ).toMatchObject({ nombre: `Centro Después ${rol}` });
    });

    it('DELETE /centros-medicos/:id responde 200 y borra el centro', async () => {
      const propio = await crearCentro(`Centro a Borrar ${rol}`);

      const res = await request(app.getHttpServer())
        .delete(`/centros-medicos/${propio.id}`)
        .set('Authorization', `Bearer ${token()}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
      expect(
        await ds.getRepository(CentroMedico).existsBy({ id: propio.id }),
      ).toBe(false);
    });

    it('DELETE /bloques-horarios/:id responde 200 y borra el bloque', async () => {
      const propio = await crearBloque();

      const res = await request(app.getHttpServer())
        .delete(`/bloques-horarios/${propio.id}`)
        .set('Authorization', `Bearer ${token()}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ message: 'Bloque eliminado' });
      expect(
        await ds.getRepository(BloqueHorario).existsBy({ id: propio.id }),
      ).toBe(false);
    });
  });

  it('sin sesión, GET /centros-medicos responde 200 con el listado', async () => {
    const res = await request(app.getHttpServer()).get('/centros-medicos');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ nombre: 'Centro E2E' }),
      ]),
    );
  });

  it('sin sesión, GET /bloques-horarios responde 200 con el listado', async () => {
    const res = await request(app.getHttpServer()).get('/bloques-horarios');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      datos: expect.arrayContaining([
        expect.objectContaining({
          medico: expect.objectContaining({
            nombreCompleto: 'Médico E2E',
          }) as unknown,
        }),
      ]) as unknown,
      meta: expect.any(Object) as unknown,
    });
  });
});
