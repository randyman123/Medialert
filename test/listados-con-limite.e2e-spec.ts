import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { RegistroAuditoria } from './../src/auditoria/entities/registro-auditoria.entity';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Listados con límite (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const registrosCreados: number[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    ds = app.get(DataSource);
  });

  afterAll(async () => {
    if (registrosCreados.length) {
      await ds.getRepository(RegistroAuditoria).delete(registrosCreados);
    }
    await app.close();
  });

  it.each(['0', '101', 'abc', '1.5'])(
    'como ADMIN, GET /auditoria?limite=%s responde 400',
    async (limite) => {
      const token = jwt.sign(
        { sub: 1, rol: 'ADMIN' },
        process.env.JWT_SECRETO!,
      );

      const res = await request(app.getHttpServer())
        .get(`/auditoria?limite=${limite}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(400);
    },
  );

  it('como ADMIN, GET /auditoria sin limite devuelve los 50 registros más recientes', async () => {
    // 55 registros, uno por uno, para que cada id sea mayor que el anterior.
    // Son más que 50, así se nota si el tope no se aplica.
    const repo = ds.getRepository(RegistroAuditoria);
    for (let i = 1; i <= 55; i++) {
      const registro = await repo.save({
        accion: 'RESERVA_CREADA' as const,
        entidad: 'PruebaLimite',
        entidadId: i,
      });
      registrosCreados.push(Number(registro.id));
    }
    const token = jwt.sign({ sub: 1, rol: 'ADMIN' }, process.env.JWT_SECRETO!);

    const res = await request(app.getHttpServer())
      .get('/auditoria')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    // Los más recientes primero: del registro 55 al 6.
    const esperados = Array.from({ length: 50 }, (_, i) => 55 - i);
    expect(
      (res.body as { entidadId: number | string }[]).map((r) =>
        Number(r.entidadId),
      ),
    ).toEqual(esperados);
  });
});
