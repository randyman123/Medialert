import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';
import { BloqueHorario } from './../src/bloques-horarios/entities/bloques-horario.entity';
import { CentroMedico } from './../src/centros-medicos/entities/centro-medico.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { Reserva } from './../src/reservas/entities/reserva.entity';
import { ModalidadAtencion } from './../src/common/enums/modalidad-atencion.enum';

describe('Link de telemedicina generado por el sistema (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let token: string;
  let centro: CentroMedico;
  let medico: Medico;
  let bloque: BloqueHorario;

  const reservar = (body: object) =>
    request(app.getHttpServer())
      .post('/telemedicina/reservar')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const reservasDelBloque = () =>
    ds
      .getRepository(Reserva)
      .find({ where: { bloqueHorario: { id: bloque.id } } });

  const estadoDelBloque = async () =>
    (await ds.getRepository(BloqueHorario).findOneByOrFail({ id: bloque.id }))
      .estado;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();
    ds = app.get(DataSource);

    const registro = await request(app.getHttpServer())
      .post('/autenticacion/registrar')
      .send({
        nombreCompleto: 'Paciente Telemedicina 04c',
        correo: 'telemedicina-04c@medialert.cl',
        contrasena: 'correcta-04c',
      });
    expect(registro.status).toBe(201);
    token = (registro.body as { accessToken: string }).accessToken;

    centro = await ds.getRepository(CentroMedico).save({
      nombre: 'Centro Telemedicina 04c',
      direccion: 'Calle Falsa 404',
    });
    medico = await ds.getRepository(Medico).save({
      nombreCompleto: 'Médico Telemedicina 04c',
      centroMedico: centro,
    });
  });

  // Cada test parte con su propio bloque DISPONIBLE.
  beforeEach(async () => {
    bloque = await ds.getRepository(BloqueHorario).save({
      medico,
      inicio: new Date('2030-02-01T10:00:00Z'),
      fin: new Date('2030-02-01T10:30:00Z'),
      estado: 'DISPONIBLE',
      modalidad: ModalidadAtencion.TELEMEDICINA,
    });
  });

  afterEach(async () => {
    await ds
      .getRepository(Reserva)
      .delete({ bloqueHorario: { id: bloque.id } });
    await ds.getRepository(BloqueHorario).delete(bloque.id);
  });

  afterAll(async () => {
    await ds.getRepository(Medico).delete(medico.id);
    await ds.getRepository(CentroMedico).delete(centro.id);
    await app.close();
  });

  it('como PACIENTE, reservar sin linkTelemedicina crea la reserva con la sala que genera el sistema', async () => {
    const salaDelSistema = `https://demo.daily.co/medialert-telemedicina-${bloque.id}`;

    const res = await reservar({
      bloqueHorarioId: Number(bloque.id),
      motivo: 'Consulta remota 04c',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ linkTelemedicina: salaDelSistema });

    const reservas = await reservasDelBloque();
    expect(reservas).toHaveLength(1);
    expect(reservas[0].linkTelemedicina).toBe(salaDelSistema);
    expect(await estadoDelBloque()).toBe('RESERVADO');
  });

  it('como PACIENTE, reservar enviando linkTelemedicina responde 400 y no crea la reserva', async () => {
    const res = await reservar({
      bloqueHorarioId: Number(bloque.id),
      motivo: 'Consulta remota 04c',
      linkTelemedicina: 'https://sitio-falso.example.com/sala',
    });

    // Se comparan juntos para ver todo lo que pasó si falla.
    expect({
      status: res.status,
      linksGuardados: (await reservasDelBloque()).map(
        (reserva) => reserva.linkTelemedicina,
      ),
      estadoBloque: await estadoDelBloque(),
    }).toEqual({
      status: 400,
      linksGuardados: [],
      estadoBloque: 'DISPONIBLE',
    });
    // El 400 es por el link y no por otro campo.
    expect((res.body as { message: string[] }).message).toEqual([
      'property linkTelemedicina should not exist',
    ]);
  });
});
