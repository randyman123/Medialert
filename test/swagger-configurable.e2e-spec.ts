import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

// Crea la app como los demás e2e, con SWAGGER_ENABLED fijado por el test
// (undefined = sin la variable), para no depender de lo que traiga la shell.
async function crearAppConSwagger(valor: string | undefined) {
  if (valor === undefined) {
    delete process.env.SWAGGER_ENABLED;
  } else {
    process.env.SWAGGER_ENABLED = valor;
  }

  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app: INestApplication<App> = moduleFixture.createNestApplication();
  configurarApp(app);
  await app.init();
  return app;
}

describe('Swagger con SWAGGER_ENABLED=true (e2e)', () => {
  let app: INestApplication<App>;
  const valorOriginal = process.env.SWAGGER_ENABLED;

  beforeAll(async () => {
    app = await crearAppConSwagger('true');
  });

  afterAll(async () => {
    await app.close();
    if (valorOriginal === undefined) {
      delete process.env.SWAGGER_ENABLED;
    } else {
      process.env.SWAGGER_ENABLED = valorOriginal;
    }
  });

  it('GET /api responde 200 con la página de Swagger, y GET /api-json trae el título "MediAlert API"', async () => {
    const pagina = await request(app.getHttpServer()).get('/api');

    expect(pagina.status).toBe(200);
    expect(pagina.text).toContain('swagger-ui');

    const documento = await request(app.getHttpServer()).get('/api-json');

    expect(documento.status).toBe(200);
    expect(documento.body).toMatchObject({ info: { title: 'MediAlert API' } });
  });
});

describe('Swagger sin SWAGGER_ENABLED (e2e)', () => {
  let app: INestApplication<App>;
  const valorOriginal = process.env.SWAGGER_ENABLED;

  beforeAll(async () => {
    app = await crearAppConSwagger(undefined);
  });

  afterAll(async () => {
    await app.close();
    if (valorOriginal === undefined) {
      delete process.env.SWAGGER_ENABLED;
    } else {
      process.env.SWAGGER_ENABLED = valorOriginal;
    }
  });

  it('GET /api responde 404', async () => {
    const pagina = await request(app.getHttpServer()).get('/api');

    expect(pagina.status).toBe(404);
  });

  it('GET /api-json y GET /api-yaml también responden 404', async () => {
    const json = await request(app.getHttpServer()).get('/api-json');
    const yaml = await request(app.getHttpServer()).get('/api-yaml');

    expect({ json: json.status, yaml: yaml.status }).toEqual({
      json: 404,
      yaml: 404,
    });
  });
});

describe.each(['TRUE', '1', 'si'])(
  'Swagger con SWAGGER_ENABLED=%s (e2e)',
  (valor) => {
    let app: INestApplication<App>;
    const valorOriginal = process.env.SWAGGER_ENABLED;

    beforeAll(async () => {
      app = await crearAppConSwagger(valor);
    });

    afterAll(async () => {
      await app.close();
      if (valorOriginal === undefined) {
        delete process.env.SWAGGER_ENABLED;
      } else {
        process.env.SWAGGER_ENABLED = valorOriginal;
      }
    });

    it('GET /api responde 404: solo el texto exacto "true" enciende Swagger', async () => {
      const pagina = await request(app.getHttpServer()).get('/api');

      expect(pagina.status).toBe(404);
    });
  },
);
