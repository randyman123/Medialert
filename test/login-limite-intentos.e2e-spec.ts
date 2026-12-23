import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Límite de intentos en el login (e2e)', () => {
  let app: INestApplication<App>;

  const credenciales = {
    correo: 'limite-login-04b@medialert.cl',
    contrasena: 'correcta-04b',
  };

  const login = (contrasena: string) =>
    request(app.getHttpServer())
      .post('/autenticacion/login')
      .send({ correo: credenciales.correo, contrasena });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    const registro = await request(app.getHttpServer())
      .post('/autenticacion/registrar')
      .send({ nombreCompleto: 'Paciente Límite 04b', ...credenciales });
    expect(registro.status).toBe(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('tras 5 intentos en un minuto, el sexto responde 429 con un mensaje claro, aunque la contraseña sea correcta', async () => {
    for (let intento = 1; intento <= 5; intento += 1) {
      const fallido = await login('incorrecta-04b');
      expect({ intento, status: fallido.status }).toEqual({
        intento,
        status: 401,
      });
    }

    const sexto = await login(credenciales.contrasena);

    expect(sexto.status).toBe(429);
    expect(sexto.body).toMatchObject({
      message:
        'Demasiados intentos de inicio de sesión. Espera un minuto y vuelve a intentarlo.',
    });
  });
});

describe('Límite de intentos en el login detrás de un proxy (e2e)', () => {
  let app: INestApplication<App>;

  const credenciales = {
    correo: 'limite-proxy-04b@medialert.cl',
    contrasena: 'correcta-04b',
  };

  // El proxy anota la IP del cliente en X-Forwarded-For.
  const loginDesde = (ip: string, contrasena: string) =>
    request(app.getHttpServer())
      .post('/autenticacion/login')
      .set('X-Forwarded-For', ip)
      .send({ correo: credenciales.correo, contrasena });

  beforeAll(async () => {
    process.env.TRUST_PROXY_SALTOS = '1';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    const registro = await request(app.getHttpServer())
      .post('/autenticacion/registrar')
      .send({ nombreCompleto: 'Paciente Proxy 04b', ...credenciales });
    expect(registro.status).toBe(201);
  });

  afterAll(async () => {
    delete process.env.TRUST_PROXY_SALTOS;
    await app.close();
  });

  it('con una IP bloqueada, otra IP inicia sesión con normalidad', async () => {
    const ipBloqueada = '203.0.113.10';
    const otraIp = '203.0.113.20';

    for (let intento = 1; intento <= 5; intento += 1) {
      await loginDesde(ipBloqueada, 'incorrecta-04b');
    }
    const bloqueado = await loginDesde(ipBloqueada, credenciales.contrasena);
    expect(bloqueado.status).toBe(429);

    const otro = await loginDesde(otraIp, credenciales.contrasena);

    expect(otro.status).toBe(201);
    expect(otro.body).toHaveProperty('accessToken');
  });

  it('pasado el minuto, la IP bloqueada vuelve a iniciar sesión', async () => {
    const ip = '203.0.113.30';
    const inicio = Date.now();
    // Reloj simulado: adelanta el tiempo sin esperar un minuto real.
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(inicio);

    try {
      for (let intento = 1; intento <= 5; intento += 1) {
        await loginDesde(ip, 'incorrecta-04b');
      }
      const bloqueado = await loginDesde(ip, credenciales.contrasena);
      expect(bloqueado.status).toBe(429);

      reloj.mockReturnValue(inicio + 59_000);
      const antesDelMinuto = await loginDesde(ip, credenciales.contrasena);
      expect(antesDelMinuto.status).toBe(429);

      reloj.mockReturnValue(inicio + 61_000);
      const pasadoElMinuto = await loginDesde(ip, credenciales.contrasena);
      expect(pasadoElMinuto.status).toBe(201);
      expect(pasadoElMinuto.body).toHaveProperty('accessToken');
    } finally {
      reloj.mockRestore();
    }
  });

  it('inventar IPs en X-Forwarded-For no evita el límite', async () => {
    const ipReal = '203.0.113.40';
    // El cliente manda una IP inventada y el proxy agrega la real al final.
    const loginInventando = (numero: number, contrasena: string) =>
      loginDesde(`198.51.100.${numero}, ${ipReal}`, contrasena);

    for (let intento = 1; intento <= 5; intento += 1) {
      const fallido = await loginInventando(intento, 'incorrecta-04b');
      expect({ intento, status: fallido.status }).toEqual({
        intento,
        status: 401,
      });
    }

    const sexto = await loginInventando(6, credenciales.contrasena);
    expect(sexto.status).toBe(429);
  });
});

describe('TRUST_PROXY_SALTOS inválido (e2e)', () => {
  let app: INestApplication<App>;

  const logFalso = {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  };

  afterEach(async () => {
    delete process.env.TRUST_PROXY_SALTOS;
    await app.close();
  });

  it.each(['abc', '-1', '1.5', 'Infinity'])(
    'con TRUST_PROXY_SALTOS inválido no confía en ningún proxy y avisa en el log (%s)',
    async (valor) => {
      process.env.TRUST_PROXY_SALTOS = valor;
      logFalso.warn.mockClear();

      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = moduleFixture.createNestApplication();
      app.useLogger(logFalso);
      configurarApp(app);
      await app.init();

      // Cada intento dice venir de otra IP. Si no se confía en el proxy, todos
      // cuentan para la misma IP real y el sexto queda bloqueado.
      const estados: number[] = [];
      for (let intento = 1; intento <= 6; intento += 1) {
        const res = await request(app.getHttpServer())
          .post('/autenticacion/login')
          .set('X-Forwarded-For', `203.0.113.${intento}`)
          .send({
            correo: 'no-existe-04b@medialert.cl',
            contrasena: 'cualquiera-04b',
          });
        estados.push(res.status);
      }
      expect(estados).toEqual([401, 401, 401, 401, 401, 429]);

      expect(logFalso.warn).toHaveBeenCalledWith(
        expect.stringContaining('TRUST_PROXY_SALTOS'),
        expect.anything(),
      );
    },
  );
});
