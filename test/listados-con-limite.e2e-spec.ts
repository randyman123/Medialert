import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { RegistroAuditoria } from './../src/auditoria/entities/registro-auditoria.entity';
import { CentroMedico } from './../src/centros-medicos/entities/centro-medico.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { BloqueHorario } from './../src/bloques-horarios/entities/bloques-horario.entity';
import { ModalidadAtencion } from './../src/common/enums/modalidad-atencion.enum';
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

  describe('bloques horarios', () => {
    let centro: CentroMedico;
    let medicoA: Medico;
    let medicoB: Medico;
    // Bloques por nombre, para escribir a mano qué esperamos en cada caso.
    const bloques: Record<string, BloqueHorario> = {};

    beforeAll(async () => {
      centro = await ds.getRepository(CentroMedico).save({
        nombre: 'Centro Listado Bloques',
        direccion: 'Calle Listado 100',
      });
      medicoA = await ds.getRepository(Medico).save({
        nombreCompleto: 'Médico A Listado',
        centroMedico: centro,
      });
      medicoB = await ds.getRepository(Medico).save({
        nombreCompleto: 'Médico B Listado',
        centroMedico: centro,
      });

      const T = ModalidadAtencion.TELEMEDICINA;
      const P = ModalidadAtencion.PRESENCIAL;
      // Con los filtros del caso completo (médico A, DISPONIBLE, TELEMEDICINA,
      // de 2031-01-01 a 2031-12-31) solo pasan a2, a5 y a6.
      const datos = [
        ['a1', medicoA, '2030-06-10', 'DISPONIBLE', T], // antes de desde
        ['a2', medicoA, '2031-03-10', 'DISPONIBLE', T],
        ['a3', medicoA, '2031-03-11', 'RESERVADO', T], // otro estado
        ['a4', medicoA, '2031-03-12', 'DISPONIBLE', P], // otra modalidad
        ['a5', medicoA, '2031-03-13', 'DISPONIBLE', T],
        ['a6', medicoA, '2031-03-14', 'DISPONIBLE', T],
        ['a7', medicoA, '2032-06-10', 'DISPONIBLE', T], // después de hasta
        ['b1', medicoB, '2031-03-15', 'DISPONIBLE', T], // otro médico
      ] as const;
      for (const [nombre, medico, dia, estado, modalidad] of datos) {
        bloques[nombre] = await ds.getRepository(BloqueHorario).save({
          medico,
          inicio: new Date(`${dia}T10:00:00Z`),
          fin: new Date(`${dia}T10:30:00Z`),
          estado,
          modalidad,
        });
      }
    });

    afterAll(async () => {
      await ds
        .getRepository(BloqueHorario)
        .delete(Object.values(bloques).map((b) => b.id));
      await ds.getRepository(Medico).delete([medicoA.id, medicoB.id]);
      await ds.getRepository(CentroMedico).delete(centro.id);
    });

    // Las URLs son funciones porque los ids se crean en beforeAll.
    it.each([
      [
        'solo con medicoId usa página 1 y límite 10',
        () => `/bloques-horarios?medicoId=${medicoA.id}`,
        ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'],
        { pagina: 1, limite: 10, total: 7, totalPaginas: 1 },
      ],
      [
        'con todos los filtros, pagina=2 y limite=2 trae la segunda página',
        () =>
          `/bloques-horarios?medicoId=${medicoA.id}&estado=DISPONIBLE` +
          '&modalidad=TELEMEDICINA&desde=2031-01-01&hasta=2031-12-31' +
          '&pagina=2&limite=2',
        ['a6'],
        { pagina: 2, limite: 2, total: 3, totalPaginas: 2 },
      ],
    ])(
      'sin sesión, GET /bloques-horarios %s',
      async (_nombre, url, esperados, metaEsperada) => {
        const res = await request(app.getHttpServer()).get(url());

        expect(res.status).toBe(200);
        const body = res.body as {
          datos: { id: number | string }[];
          meta: unknown;
        };
        expect(body.datos.map((b) => Number(b.id))).toEqual(
          esperados.map((nombre) => Number(bloques[nombre].id)),
        );
        expect(body.meta).toEqual(metaEsperada);
      },
    );

    it.each([
      'pagina=0',
      'pagina=-1',
      'pagina=abc',
      'pagina=1.5',
      'limite=0',
      'limite=101',
      'limite=1000000',
      'limite=abc',
      'limite=1.5',
    ])('sin sesión, GET /bloques-horarios?%s responde 400', async (query) => {
      const res = await request(app.getHttpServer()).get(
        `/bloques-horarios?${query}`,
      );

      expect(res.status).toBe(400);
    });

    it.each([
      'estado=FOO',
      'modalidad=foo',
      'medicoId=abc',
      'medicoId=0',
      'medicoId=-1',
      'medicoId=1.5',
    ])('sin sesión, GET /bloques-horarios?%s responde 400', async (query) => {
      const res = await request(app.getHttpServer()).get(
        `/bloques-horarios?${query}`,
      );

      expect(res.status).toBe(400);
    });
  });
});
