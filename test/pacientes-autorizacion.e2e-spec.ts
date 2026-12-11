import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('Datos de pacientes protegidos (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(['/pacientes', '/pacientes/1'])(
    'sin sesión, GET %s responde 401 y ningún dato',
    async (ruta) => {
      const res = await request(app.getHttpServer()).get(ruta);

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        statusCode: 401,
        message: expect.any(String) as unknown,
        error: 'Unauthorized',
      });
    },
  );
});
