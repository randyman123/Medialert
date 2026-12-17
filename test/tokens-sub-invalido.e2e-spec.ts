import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Tokens con usuario (sub) inválido rechazados (e2e)', () => {
  let app: INestApplication<App>;
  let tokenRegistro: string;
  let tokenLogin: string;

  const credenciales = {
    correo: 'paciente-sub-03d@medialert.test',
    contrasena: '123456',
  };

  const tokenConSub = (sub: unknown) =>
    jwt.sign({ sub, rol: 'PACIENTE' }, process.env.JWT_SECRETO!);

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    const registro = await request(app.getHttpServer())
      .post('/autenticacion/registrar')
      .send({ nombreCompleto: 'Paciente Sub 03d', ...credenciales });
    expect(registro.status).toBe(201);
    tokenRegistro = (registro.body as { accessToken: string }).accessToken;

    const login = await request(app.getHttpServer())
      .post('/autenticacion/login')
      .send(credenciales);
    expect(login.status).toBe(201);
    tokenLogin = (login.body as { accessToken: string }).accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('con el token real del login, GET /reservas/mis responde 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/reservas/mis')
      .set('Authorization', `Bearer ${tokenLogin}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('con el token real del registro, GET /reservas/mis responde 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/reservas/mis')
      .set('Authorization', `Bearer ${tokenRegistro}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it.each([
    ['texto vacío', ''],
    ['texto "0"', '0'],
    ['número 0', 0],
    ['número negativo', -5],
    ['texto negativo', '-5'],
    ['número decimal', 1.5],
    ['texto decimal', '1.5'],
    ['texto hexadecimal "0x1"', '0x1'],
    ['texto con exponente "1e3"', '1e3'],
    ['texto con espacio " 5"', ' 5'],
  ])(
    'con sub %s, GET /reservas/mis responde 401 y ningún dato',
    async (_descripcion, sub) => {
      const res = await request(app.getHttpServer())
        .get('/reservas/mis')
        .set('Authorization', `Bearer ${tokenConSub(sub)}`);

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        statusCode: 401,
        message: expect.any(String) as unknown,
        error: 'Unauthorized',
      });
    },
  );
});
