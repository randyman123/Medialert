import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { Usuario } from './../src/usuarios/entities/usuario.entity';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Seed sin contraseñas de personal (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    // Vacías (no borradas): así ConfigModule no las rellena desde el .env local.
    process.env.SEED_ADMIN_CONTRASENA = '';
    process.env.SEED_RECEPCION_CONTRASENA = '';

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

  it('no crea ADMIN ni RECEPCION, sí el paciente demo, y la respuesta explica por qué', async () => {
    const tokenAdmin = jwt.sign(
      { sub: 1, rol: 'ADMIN' },
      process.env.JWT_SECRETO!,
    );

    const res = await request(app.getHttpServer())
      .post('/seed/base')
      .set('Authorization', `Bearer ${tokenAdmin}`);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      avisos: expect.arrayContaining([
        expect.stringContaining('SEED_ADMIN_CONTRASENA'),
        expect.stringContaining('SEED_RECEPCION_CONTRASENA'),
      ]) as unknown,
    });

    const usuarios = app.get(DataSource).getRepository(Usuario);
    expect(
      await usuarios.findOneBy({ correo: 'admin@medialert.cl' }),
    ).toBeNull();
    expect(
      await usuarios.findOneBy({ correo: 'recepcion@medialert.cl' }),
    ).toBeNull();
    expect(
      await usuarios.findOneBy({ correo: 'paciente@medialert.cl' }),
    ).not.toBeNull();
  }, 60_000);
});
