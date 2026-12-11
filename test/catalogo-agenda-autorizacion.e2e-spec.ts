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
});
