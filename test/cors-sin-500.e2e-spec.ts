import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('CORS sin 500 (e2e)', () => {
  let app: INestApplication<App>;
  const ORIGEN_NO_PERMITIDO = 'https://otro-sitio.example';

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

  it.each(['GET', 'OPTIONS'])(
    '%s / desde un origen no permitido no responde 500 ni trae Access-Control-Allow-Origin',
    async (metodo) => {
      const servidor = request(app.getHttpServer());
      const peticion =
        metodo === 'GET'
          ? servidor.get('/')
          : servidor
              .options('/')
              .set('Access-Control-Request-Method', 'GET');

      const res = await peticion.set('Origin', ORIGEN_NO_PERMITIDO);

      expect(res.status).not.toBe(500);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    },
  );
});
