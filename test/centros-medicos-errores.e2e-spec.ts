import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { CentroMedico } from './../src/centros-medicos/entities/centro-medico.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Centros médicos con errores claros (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const centrosCreados: number[] = [];
  const medicosCreados: number[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    ds = app.get(DataSource);
  });

  afterAll(async () => {
    if (medicosCreados.length) {
      await ds.getRepository(Medico).delete(medicosCreados);
    }
    if (centrosCreados.length) {
      await ds.getRepository(CentroMedico).delete(centrosCreados);
    }
    await app.close();
  });

  it.each(['ADMIN', 'RECEPCION'])(
    'como %s, borrar un centro con médicos responde 409 y el centro y sus médicos siguen ahí',
    async (rol) => {
      const centro = await ds.getRepository(CentroMedico).save({
        nombre: `Centro con Médicos ${rol}`,
        direccion: 'Calle Ocupada 300',
      });
      centrosCreados.push(centro.id);
      const medico = await ds.getRepository(Medico).save({
        nombreCompleto: `Médico del Centro ${rol}`,
        centroMedico: centro,
      });
      medicosCreados.push(medico.id);
      const token = jwt.sign({ sub: 1, rol }, process.env.JWT_SECRETO!);

      const res = await request(app.getHttpServer())
        .delete(`/centros-medicos/${centro.id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        statusCode: 409,
        message:
          'El centro médico tiene médicos asociados y no se puede eliminar',
        error: 'Conflict',
      });
      expect(
        await ds.getRepository(CentroMedico).existsBy({ id: centro.id }),
      ).toBe(true);
      expect(await ds.getRepository(Medico).existsBy({ id: medico.id })).toBe(
        true,
      );
    },
  );

  // GET es pública. PATCH y DELETE necesitan sesión de personal:
  // sin sesión responderían 401 antes de mirar el id.
  it.each([
    ['sin sesión, GET', 'get', false],
    ['como ADMIN, PATCH', 'patch', true],
    ['como ADMIN, DELETE', 'delete', true],
  ] as const)(
    '%s /centros-medicos/abc responde 400',
    async (_nombre, metodo, conSesion) => {
      let peticion = request(app.getHttpServer())[metodo](
        '/centros-medicos/abc',
      );
      if (conSesion) {
        const token = jwt.sign(
          { sub: 1, rol: 'ADMIN' },
          process.env.JWT_SECRETO!,
        );
        peticion = peticion.set('Authorization', `Bearer ${token}`);
      }

      const res = await peticion.send(
        metodo === 'patch' ? { nombre: 'Centro Válido' } : undefined,
      );

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        statusCode: 400,
        message: expect.any(String) as unknown,
        error: 'Bad Request',
      });
    },
  );
});
