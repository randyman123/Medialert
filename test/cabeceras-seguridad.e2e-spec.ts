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
