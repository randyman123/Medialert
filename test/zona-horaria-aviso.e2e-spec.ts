import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

// Historia 06d. Corre con "npm run test:e2e", que fija TZ=America/Santiago al
// lanzar Jest. La otra mitad (con UTC sí hay aviso) está en
// hora-chile-utc.e2e-spec.ts.
describe('Aviso de zona horaria al arrancar (e2e, historia 06d)', () => {
  let app: INestApplication<App>;

  const logFalso = { log: jest.fn(), error: jest.fn(), warn: jest.fn() };

  afterEach(async () => {
    await app.close();
  });

  it('con el proceso en America/Santiago, al arrancar no deja aviso de zona', async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.useLogger(logFalso);
    configurarApp(app);
    await app.init();

    const avisos = logFalso.warn.mock.calls
      .map((llamada: unknown[]) => String(llamada[0]))
      .filter((mensaje) => mensaje.includes('America/Santiago'));
    expect(avisos).toEqual([]);
  });
});
