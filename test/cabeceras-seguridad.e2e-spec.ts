import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Cabeceras de seguridad (e2e)', () => {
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

  it('GET / responde con X-Content-Type-Options: nosniff', async () => {
    const respuesta = await request(app.getHttpServer()).get('/');

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['x-content-type-options']).toBe('nosniff');
  });

  it('GET / no responde con X-Powered-By', async () => {
    const respuesta = await request(app.getHttpServer()).get('/');

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers).not.toHaveProperty('x-powered-by');
  });

  it('una respuesta de error (401 en una ruta protegida sin token) también trae nosniff', async () => {
    const respuesta = await request(app.getHttpServer()).get('/reservas/mis');

    expect(respuesta.status).toBe(401);
    expect(respuesta.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('Cabeceras de seguridad con Swagger encendido (e2e)', () => {
  let app: INestApplication<App>;
  const valorOriginal = process.env.SWAGGER_ENABLED;

  beforeAll(async () => {
    process.env.SWAGGER_ENABLED = 'true';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (valorOriginal === undefined) {
      delete process.env.SWAGGER_ENABLED;
    } else {
      process.env.SWAGGER_ENABLED = valorOriginal;
    }
  });

  it('GET /api responde 200 con nosniff, y sus scripts (swagger-ui-bundle.js, swagger-ui-init.js) responden 200 como JavaScript', async () => {
    const pagina = await request(app.getHttpServer()).get('/api');

    expect(pagina.status).toBe(200);
    expect(pagina.headers['x-content-type-options']).toBe('nosniff');

    const bundle = await request(app.getHttpServer()).get(
      '/api/swagger-ui-bundle.js',
    );
    const init = await request(app.getHttpServer()).get(
      '/api/swagger-ui-init.js',
    );

    expect({ bundle: bundle.status, init: init.status }).toEqual({
      bundle: 200,
      init: 200,
    });

    // Con nosniff, el navegador bloquea un script que no venga como JavaScript.
    expect(bundle.headers['content-type']).toMatch(/javascript/);
    expect(init.headers['content-type']).toMatch(/javascript/);
  });
});
