import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { Usuario } from './../src/usuarios/entities/usuario.entity';
import { Paciente } from './../src/pacientes/entities/paciente.entity';
import { RolUsuario } from './../src/usuarios/rol-usuario.enum';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Datos de pacientes protegidos (e2e)', () => {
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

  it.each(['/pacientes', '/pacientes/1'])(
    'sin sesión, GET %s responde 401 y ningún dato',
    async (ruta) => {
      const res = await request(app.getHttpServer()).get(ruta);

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        statusCode: 401,
        message: expect.any(String) as unknown,
        error: 'Unauthorized',
      });
    },
  );

  it.each(['/pacientes', '/pacientes/1', '/reservas'])(
    'como PACIENTE, GET %s responde 403 y ningún dato',
    async (ruta) => {
      const tokenPaciente = jwt.sign(
        { sub: 1, rol: 'PACIENTE' },
        process.env.JWT_SECRETO!,
      );

      const res = await request(app.getHttpServer())
        .get(ruta)
        .set('Authorization', `Bearer ${tokenPaciente}`);

      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        statusCode: 403,
        message: expect.any(String) as unknown,
        error: 'Forbidden',
      });
    },
  );

  describe('con un paciente en la base', () => {
    let usuario: Usuario;
    let paciente: Paciente;

    const tokenCon = (rol: string, sub: number) =>
      jwt.sign({ sub, rol }, process.env.JWT_SECRETO!);

    beforeAll(async () => {
      const ds = app.get(DataSource);
      usuario = await ds.getRepository(Usuario).save({
        correo: `paciente-e2e-${Date.now()}@medialert.test`,
        hashContrasena: 'no-se-usa',
        rol: RolUsuario.PACIENTE,
      });
      paciente = await ds.getRepository(Paciente).save({
        nombreCompleto: 'Paciente E2E',
        usuario,
      });
    });

    afterAll(async () => {
      const ds = app.get(DataSource);
      await ds.getRepository(Paciente).delete(paciente.id);
      await ds.getRepository(Usuario).delete(usuario.id);
    });

    it.each(['ADMIN', 'RECEPCION'])(
      'como %s, GET /pacientes responde 200 con el paciente',
      async (rol) => {
        const res = await request(app.getHttpServer())
          .get('/pacientes')
          .set('Authorization', `Bearer ${tokenCon(rol, 1)}`);

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({
          datos: expect.arrayContaining([
            expect.objectContaining({ nombreCompleto: 'Paciente E2E' }),
          ]) as unknown,
        });
      },
    );

    it.each(['ADMIN', 'RECEPCION'])(
      'como %s, GET /pacientes/:id responde 200 con el paciente',
      async (rol) => {
        const res = await request(app.getHttpServer())
          .get(`/pacientes/${paciente.id}`)
          .set('Authorization', `Bearer ${tokenCon(rol, 1)}`);

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ nombreCompleto: 'Paciente E2E' });
      },
    );

    it.each(['ADMIN', 'RECEPCION'])(
      'como %s, GET /reservas responde 200 con el listado',
      async (rol) => {
        const res = await request(app.getHttpServer())
          .get('/reservas')
          .set('Authorization', `Bearer ${tokenCon(rol, 1)}`);

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({
          datos: expect.any(Array) as unknown,
          meta: expect.any(Object) as unknown,
        });
      },
    );

    it('como PACIENTE, GET /reservas/mis sigue respondiendo 200', async () => {
      const res = await request(app.getHttpServer())
        .get('/reservas/mis')
        .set('Authorization', `Bearer ${tokenCon('PACIENTE', usuario.id)}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });
  });
});
