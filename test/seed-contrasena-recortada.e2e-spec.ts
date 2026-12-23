import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource, In } from 'typeorm';
import { Usuario } from './../src/usuarios/entities/usuario.entity';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';
import { fijarVariableEntorno } from './fijar-variable-entorno';

const CORREOS_PERSONAL = ['admin@medialert.cl', 'recepcion@medialert.cl'];

describe('Seed: espacios en la contraseña del personal (e2e)', () => {
  let app: INestApplication<App>;

  const adminOriginal = process.env.SEED_ADMIN_CONTRASENA;
  const recepcionOriginal = process.env.SEED_RECEPCION_CONTRASENA;

  const borrarPersonal = () =>
    app
      .get(DataSource)
      .getRepository(Usuario)
      .delete({ correo: In(CORREOS_PERSONAL) });

  // La base es compartida entre e2e y otro espera que el personal no exista:
  // cada caso parte sin personal y lo borra al terminar.
  async function arrancarApp(contrasenaAdmin: string) {
    fijarVariableEntorno('SEED_ADMIN_CONTRASENA', contrasenaAdmin);
    fijarVariableEntorno('SEED_RECEPCION_CONTRASENA', 'recepcion-04h-secreta');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();
    await borrarPersonal();
  }

  const ejecutarSeed = () =>
    request(app.getHttpServer())
      .post('/seed/base')
      .set(
        'Authorization',
        `Bearer ${jwt.sign({ sub: 1, rol: 'ADMIN' }, process.env.JWT_SECRETO!)}`,
      );

  const login = (contrasena: string) =>
    request(app.getHttpServer())
      .post('/autenticacion/login')
      .send({ correo: 'admin@medialert.cl', contrasena });

  afterEach(async () => {
    await borrarPersonal();
    await app.close();
    fijarVariableEntorno('SEED_ADMIN_CONTRASENA', adminOriginal);
    fijarVariableEntorno('SEED_RECEPCION_CONTRASENA', recepcionOriginal);
  });

  it('con SEED_ADMIN_CONTRASENA con espacios al principio y al final, admin@ entra con la contraseña recortada, la versión con espacios da 401 y el seed avisa', async () => {
    await arrancarApp('  admin-04h-secreta  ');

    const seed = await ejecutarSeed();
    expect(seed.status).toBe(201);

    const avisosDeAdmin = (seed.body as { avisos: string[] }).avisos.filter(
      (aviso) => aviso.includes('SEED_ADMIN_CONTRASENA'),
    );
    expect(avisosDeAdmin).toHaveLength(1);
    expect(avisosDeAdmin[0]).toContain('espacios');

    const recortada = await login('admin-04h-secreta');
    expect(recortada.status).toBe(201);

    const conEspacios = await login('  admin-04h-secreta  ');
    expect(conEspacios.status).toBe(401);
  }, 60_000);

  it('con SEED_ADMIN_CONTRASENA con solo espacios, no crea admin@ y la respuesta avisa que falta la variable', async () => {
    await arrancarApp('   ');

    const seed = await ejecutarSeed();
    expect(seed.status).toBe(201);

    const cuerpo = seed.body as {
      avisos: string[];
      usuarios: { admin: string | null };
    };
    expect(cuerpo.usuarios.admin).toBeNull();

    const avisosDeAdmin = cuerpo.avisos.filter((aviso) =>
      aviso.includes('SEED_ADMIN_CONTRASENA'),
    );
    expect(avisosDeAdmin).toHaveLength(1);
    expect(avisosDeAdmin[0]).toContain('falta la variable');

    const admin = await app
      .get(DataSource)
      .getRepository(Usuario)
      .findOne({ where: { correo: 'admin@medialert.cl' } });
    expect(admin).toBeNull();
  }, 60_000);
});
