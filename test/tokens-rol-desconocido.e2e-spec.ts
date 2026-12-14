import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Tokens con rol desconocido rechazados (e2e)', () => {
  let app: INestApplication<App>;

  const tokenCon = (rol: string) =>
    jwt.sign({ sub: 1, rol }, process.env.JWT_SECRETO!);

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

  it.each(['SUPERADMIN', 'admin'])(
    'con rol %s, GET /pacientes responde 401 y ningún dato',
    async (rol) => {
      const res = await request(app.getHttpServer())
        .get('/pacientes')
        .set('Authorization', `Bearer ${tokenCon(rol)}`);

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        statusCode: 401,
        message: expect.any(String) as unknown,
        error: 'Unauthorized',
      });
    },
  );

  it('con rol SUPERADMIN, GET /especialidades sigue respondiendo 200', async () => {
    const sinToken = await request(app.getHttpServer()).get('/especialidades');

    const res = await request(app.getHttpServer())
      .get('/especialidades')
      .set('Authorization', `Bearer ${tokenCon('SUPERADMIN')}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(sinToken.body);
  });
});
