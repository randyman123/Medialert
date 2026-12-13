import { Test, TestingModule } from '@nestjs/testing';
import {
  Controller,
  Get,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { CentroMedico } from './../src/centros-medicos/entities/centro-medico.entity';
import { Especialidad } from './../src/especialidades/entities/especialidad.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { AppModule } from './../src/app.module';

// Ruta "nueva" que alguien agregó sin @Public(), sin @UseGuards y sin @Roles.
// Solo existe en este test: representa el olvido que la 02c quiere cerrar.
@Controller('ruta-olvidada-e2e')
class RutaOlvidadaController {
  @Get()
  responder() {
    return { secreto: 'no deberías ver esto' };
  }
}

describe('Rutas protegidas por defecto (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let centro: CentroMedico;
  let especialidad: Especialidad;
  let medico: Medico;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [RutaOlvidadaController],
    }).compile();

    app = moduleFixture.createNestApplication();
    // Igual que src/main.ts: sin esto, login y registro sin body dan 500 y no 400.
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    ds = app.get(DataSource);
    centro = await ds.getRepository(CentroMedico).save({
      nombre: 'Centro Público E2E',
      direccion: 'Calle Abierta 1',
    });
    especialidad = await ds.getRepository(Especialidad).save({
      nombre: 'Especialidad Pública E2E',
    });
    medico = await ds.getRepository(Medico).save({
      nombreCompleto: 'Médico Público E2E',
      centroMedico: centro,
      especialidades: [especialidad],
    });
  });

  afterAll(async () => {
    await ds.getRepository(Medico).delete(medico.id);
    await ds.getRepository(Especialidad).delete(especialidad.id);
    await ds.getRepository(CentroMedico).delete(centro.id);
    await app.close();
  });

  // Las 18 rutas públicas de hoy (historia 02c). El status esperado es el que
  // responden hoy sin token; ninguna debe responder 401. Las rutas son
  // funciones porque los ids se crean en beforeAll.
  const FECHA = '2030-01-01';
  const RUTAS_PUBLICAS: [string, 'get' | 'post', () => string, number][] = [
    ['GET /', 'get', () => '/', 200],
    [
      'POST /autenticacion/registrar (sin body)',
      'post',
      () => '/autenticacion/registrar',
      400,
    ],
    [
      'POST /autenticacion/login (sin body)',
      'post',
      () => '/autenticacion/login',
      400,
    ],
    ['GET /centros-medicos', 'get', () => '/centros-medicos', 200],
    [
      'GET /centros-medicos/:id',
      'get',
      () => `/centros-medicos/${centro.id}`,
      200,
    ],
    ['GET /especialidades', 'get', () => '/especialidades', 200],
    [
      'GET /especialidades/:id',
      'get',
      () => `/especialidades/${especialidad.id}`,
      200,
    ],
    [
      'GET /especialidades/:id/fechas-disponibles',
      'get',
      () => `/especialidades/${especialidad.id}/fechas-disponibles`,
      200,
    ],
    [
      'GET /especialidades/:id/medicos-disponibles',
      'get',
      () =>
        `/especialidades/${especialidad.id}/medicos-disponibles?fecha=${FECHA}`,
      200,
    ],
    ['GET /medicos', 'get', () => '/medicos', 200],
    ['GET /medicos/:id', 'get', () => `/medicos/${medico.id}`, 200],
    [
      'GET /medicos/:id/disponibilidad',
      'get',
      () => `/medicos/${medico.id}/disponibilidad?fecha=${FECHA}`,
      200,
    ],
    ['GET /bloques-horarios', 'get', () => '/bloques-horarios', 200],
    [
      'GET /agenda',
      'get',
      () => `/agenda?medicoId=${medico.id}&fecha=${FECHA}`,
      200,
    ],
    [
      'GET /telemedicina/especialidades',
      'get',
      () => '/telemedicina/especialidades',
      200,
    ],
    [
      'GET /telemedicina/medicos/:especialidadId',
      'get',
      () => `/telemedicina/medicos/${especialidad.id}`,
      200,
    ],
    [
      'GET /telemedicina/horarios/:medicoId',
      'get',
      () => `/telemedicina/horarios/${medico.id}?fecha=${FECHA}`,
      200,
    ],
    // Apagado en el e2e (SEED_BOOTSTRAP_ENABLED no es 'true'): 403 propio, no de sesión.
    ['POST /seed/bootstrap', 'post', () => '/seed/bootstrap', 403],
  ];

  it.each(RUTAS_PUBLICAS)(
    'sin sesión, %s responde como hoy y no pide sesión',
    async (_nombre, metodo, ruta, statusEsperado) => {
      const res = await request(app.getHttpServer())[metodo](ruta());

      expect(res.status).not.toBe(401);
      expect(res.status).toBe(statusEsperado);
    },
  );

  it('sin sesión, POST /seed/bootstrap responde el 403 de seed apagado', async () => {
    const res = await request(app.getHttpServer()).post('/seed/bootstrap');

    expect(res.body).toMatchObject({
      statusCode: 403,
      message: 'Seed bootstrap deshabilitado',
    });
  });

  it('sin sesión, una ruta no marcada como pública responde 401', async () => {
    const res = await request(app.getHttpServer()).get('/ruta-olvidada-e2e');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      statusCode: 401,
      message: expect.any(String) as unknown,
      error: 'Unauthorized',
    });
  });

  it.each(['ADMIN', 'RECEPCION', 'MEDICO', 'PACIENTE'])(
    'como %s, una ruta que no declara roles responde 403',
    async (rol) => {
      const token = jwt.sign({ sub: 1, rol }, process.env.JWT_SECRETO!);

      const res = await request(app.getHttpServer())
        .get('/ruta-olvidada-e2e')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        statusCode: 403,
        message: expect.any(String) as unknown,
        error: 'Forbidden',
      });
    },
  );
});
