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
