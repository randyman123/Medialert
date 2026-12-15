import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

describe('Listados con límite (e2e)', () => {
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
});
