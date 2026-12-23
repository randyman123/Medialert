import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource, In } from 'typeorm';
import { Usuario } from './../src/usuarios/entities/usuario.entity';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';
import { fijarVariableEntorno } from './fijar-variable-entorno';

const CORREOS_PERSONAL = ['admin@medialert.cl', 'recepcion@medialert.cl'];

describe('Seed: POST /seed/bootstrap (e2e)', () => {
  let app: INestApplication<App>;

  const bootstrapOriginal = process.env.SEED_BOOTSTRAP_ENABLED;
  const adminOriginal = process.env.SEED_ADMIN_CONTRASENA;
  const recepcionOriginal = process.env.SEED_RECEPCION_CONTRASENA;

  const borrarPersonal = () =>
    app
      .get(DataSource)
      .getRepository(Usuario)
      .delete({ correo: In(CORREOS_PERSONAL) });

  // La base es compartida entre e2e y otro espera que el personal no exista:
  // cada caso parte sin personal y lo borra al terminar.
  async function arrancarApp(bootstrap: string) {
    fijarVariableEntorno('SEED_BOOTSTRAP_ENABLED', bootstrap);
    fijarVariableEntorno('SEED_ADMIN_CONTRASENA', 'admin-05c-secreta');
    fijarVariableEntorno('SEED_RECEPCION_CONTRASENA', 'recepcion-05c-secreta');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();
    await borrarPersonal();
  }

  const bootstrap = () => request(app.getHttpServer()).post('/seed/bootstrap');

  const login = (correo: string, contrasena: string) =>
    request(app.getHttpServer())
      .post('/autenticacion/login')
      .send({ correo, contrasena });

  afterEach(async () => {
    await borrarPersonal();
    await app.close();
    fijarVariableEntorno('SEED_BOOTSTRAP_ENABLED', bootstrapOriginal);
    fijarVariableEntorno('SEED_ADMIN_CONTRASENA', adminOriginal);
    fijarVariableEntorno('SEED_RECEPCION_CONTRASENA', recepcionOriginal);
  });

  it('con SEED_BOOTSTRAP_ENABLED=true, sin sesión, POST /seed/bootstrap responde 201 y admin@ y recepcion@ entran con las contraseñas configuradas', async () => {
    await arrancarApp('true');

    const seed = await bootstrap();
    expect(seed.status).toBe(201);

    const admin = await login('admin@medialert.cl', 'admin-05c-secreta');
    expect(admin.status).toBe(201);

    const recepcion = await login(
      'recepcion@medialert.cl',
      'recepcion-05c-secreta',
    );
    expect(recepcion.status).toBe(201);
  }, 60_000);

  it('con SEED_BOOTSTRAP_ENABLED=TRUE, responde 403 y no crea admin@', async () => {
    await arrancarApp('TRUE');

    const seed = await bootstrap();
    expect(seed.body).toMatchObject({
      statusCode: 403,
      message: 'Seed bootstrap deshabilitado',
    });

    const admin = await app
      .get(DataSource)
      .getRepository(Usuario)
      .findOne({ where: { correo: 'admin@medialert.cl' } });
    expect(admin).toBeNull();
  }, 60_000);
});
