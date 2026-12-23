import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

// Pública a propósito: la pantalla de login la muestra (historia 04a).
const CONTRASENA_PACIENTE_DEMO = 'demo-medialert';

describe('Seed: contraseña pública del paciente demo (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('paciente@ entra con demo-medialert y recibe 401 con 123456', async () => {
    const tokenAdmin = jwt.sign(
      { sub: 1, rol: 'ADMIN' },
      process.env.JWT_SECRETO!,
    );

    const seed = await request(app.getHttpServer())
      .post('/seed/base')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(seed.status).toBe(201);

    const conContrasenaDemo = await request(app.getHttpServer())
      .post('/autenticacion/login')
      .send({
        correo: 'paciente@medialert.cl',
        contrasena: CONTRASENA_PACIENTE_DEMO,
      });
    expect(conContrasenaDemo.status).toBe(201);
    expect(conContrasenaDemo.body).toHaveProperty('accessToken');

    const conContrasenaVieja = await request(app.getHttpServer())
      .post('/autenticacion/login')
      .send({ correo: 'paciente@medialert.cl', contrasena: '123456' });
    expect(conContrasenaVieja.status).toBe(401);
  }, 60_000);
});
