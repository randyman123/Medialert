import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource, In } from 'typeorm';
import { Usuario } from './../src/usuarios/entities/usuario.entity';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

const CORREOS_PERSONAL = ['admin@medialert.cl', 'recepcion@medialert.cl'];
const CONTRASENAS_CONFIGURADAS: Record<string, string> = {
  'admin@medialert.cl': 'admin-e2e-secreta',
  'recepcion@medialert.cl': 'recepcion-e2e-secreta',
};

describe('Seed con contraseñas de personal configuradas (e2e)', () => {
  let app: INestApplication<App>;

  const borrarPersonal = () =>
    app
      .get(DataSource)
      .getRepository(Usuario)
      .delete({ correo: In(CORREOS_PERSONAL) });

  beforeAll(async () => {
    process.env.SEED_ADMIN_CONTRASENA =
      CONTRASENAS_CONFIGURADAS['admin@medialert.cl'];
    process.env.SEED_RECEPCION_CONTRASENA =
      CONTRASENAS_CONFIGURADAS['recepcion@medialert.cl'];

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    // La base es compartida entre e2e: partimos sin personal para que el
    // seed lo cree con las contraseñas de este test...
    await borrarPersonal();
  });

  afterAll(async () => {
    // ...y lo borramos al final, porque otro e2e espera que no exista.
    await borrarPersonal();
    await app.close();
  });

  it('admin@ y recepcion@ reciben 401 con 123456 y entran con la contraseña configurada', async () => {
    const tokenAdmin = jwt.sign(
      { sub: 1, rol: 'ADMIN' },
      process.env.JWT_SECRETO!,
    );

    const seed = await request(app.getHttpServer())
      .post('/seed/base')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(seed.status).toBe(201);

    for (const correo of CORREOS_PERSONAL) {
      const conContrasenaVieja = await request(app.getHttpServer())
        .post('/autenticacion/login')
        .send({ correo, contrasena: '123456' });
      expect({ correo, status: conContrasenaVieja.status }).toEqual({
        correo,
        status: 401,
      });

      const conContrasenaConfigurada = await request(app.getHttpServer())
        .post('/autenticacion/login')
        .send({ correo, contrasena: CONTRASENAS_CONFIGURADAS[correo] });
      expect({ correo, status: conContrasenaConfigurada.status }).toEqual({
        correo,
        status: 201,
      });
      expect(conContrasenaConfigurada.body).toHaveProperty('accessToken');
    }
  }, 60_000);
});
