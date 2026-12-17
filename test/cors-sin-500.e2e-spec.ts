import { Test, TestingModule } from '@nestjs/testing';
import { ConsoleLogger, INestApplication } from '@nestjs/common';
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

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(['GET', 'OPTIONS'])(
    '%s / desde un origen no permitido no responde 500 ni trae Access-Control-Allow-Origin',
    async (metodo) => {
      const servidor = request(app.getHttpServer());
      const peticion =
        metodo === 'GET'
          ? servidor.get('/')
          : servidor.options('/').set('Access-Control-Request-Method', 'GET');

      const res = await peticion.set('Origin', ORIGEN_NO_PERMITIDO);

      expect(res.status).not.toBe(500);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    },
  );

  it('GET / desde un origen no permitido deja un solo aviso con el origen, sin error', async () => {
    const aviso = jest.spyOn(ConsoleLogger.prototype, 'warn');
    const error = jest.spyOn(ConsoleLogger.prototype, 'error');

    await request(app.getHttpServer())
      .get('/')
      .set('Origin', ORIGEN_NO_PERMITIDO);

    expect(aviso).toHaveBeenCalledTimes(1);
    expect(aviso).toHaveBeenCalledWith(
      expect.stringContaining(ORIGEN_NO_PERMITIDO),
      'CORS',
    );
    expect(error).not.toHaveBeenCalled();
  });

  it('GET / desde un origen permitido recibe Access-Control-Allow-Origin con ese origen', async () => {
    const res = await request(app.getHttpServer())
      .get('/')
      .set('Origin', 'http://localhost:5173');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
  });

  it('GET / sin origen funciona igual que hoy', async () => {
    await request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });
});
