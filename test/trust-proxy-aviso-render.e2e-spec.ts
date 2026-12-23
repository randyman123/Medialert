import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Aviso si falta TRUST_PROXY_SALTOS en Render (e2e)', () => {
  let app: INestApplication<App>;

  const renderOriginal = process.env.RENDER_EXTERNAL_URL;
  const saltosOriginal = process.env.TRUST_PROXY_SALTOS;

  const logFalso = {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  };

  // undefined = sin la variable; así el test no depende de la shell.
  function fijarVariable(nombre: string, valor: string | undefined) {
    if (valor === undefined) {
      delete process.env[nombre];
    } else {
      process.env[nombre] = valor;
    }
  }

  async function arrancarApp(variables: {
    render: string | undefined;
    saltos: string | undefined;
  }) {
    fijarVariable('RENDER_EXTERNAL_URL', variables.render);
    fijarVariable('TRUST_PROXY_SALTOS', variables.saltos);
    logFalso.warn.mockClear();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.useLogger(logFalso);
    configurarApp(app);
    await app.init();
  }

  // Los avisos del log que nombran TRUST_PROXY_SALTOS.
  function avisosDeSaltos() {
    return logFalso.warn.mock.calls
      .map((llamada: unknown[]) => String(llamada[0]))
      .filter((mensaje) => mensaje.includes('TRUST_PROXY_SALTOS'));
  }

  afterEach(async () => {
    await app.close();
    fijarVariable('RENDER_EXTERNAL_URL', renderOriginal);
    fijarVariable('TRUST_PROXY_SALTOS', saltosOriginal);
  });

  it('con RENDER_EXTERNAL_URL y sin TRUST_PROXY_SALTOS, al arrancar avisa en el log nombrando TRUST_PROXY_SALTOS', async () => {
    await arrancarApp({
      render: 'https://medialert-e2e.onrender.com',
      saltos: undefined,
    });

    expect(avisosDeSaltos()).toHaveLength(1);
  });

  it('sin RENDER_EXTERNAL_URL y sin TRUST_PROXY_SALTOS, al arrancar no deja ese aviso', async () => {
    await arrancarApp({ render: undefined, saltos: undefined });

    expect(avisosDeSaltos()).toEqual([]);
  });

  it('con RENDER_EXTERNAL_URL y TRUST_PROXY_SALTOS=1, al arrancar no deja ese aviso', async () => {
    await arrancarApp({
      render: 'https://medialert-e2e.onrender.com',
      saltos: '1',
    });

    expect(avisosDeSaltos()).toEqual([]);
  });

  it.each([
    ['vacía', ''],
    ['con solo espacios', '  '],
  ])(
    'con RENDER_EXTERNAL_URL y TRUST_PROXY_SALTOS %s, también avisa',
    async (_caso, saltos) => {
      await arrancarApp({
        render: 'https://medialert-e2e.onrender.com',
        saltos,
      });

      expect(avisosDeSaltos()).toHaveLength(1);
    },
  );
});
