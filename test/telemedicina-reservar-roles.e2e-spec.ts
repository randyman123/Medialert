import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as jwt from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';
import { BloqueHorario } from './../src/bloques-horarios/entities/bloques-horario.entity';
import { CentroMedico } from './../src/centros-medicos/entities/centro-medico.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { Reserva } from './../src/reservas/entities/reserva.entity';
import { ModalidadAtencion } from './../src/common/enums/modalidad-atencion.enum';

describe('Telemedicina: quién puede reservar (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let centro: CentroMedico;
  let medico: Medico;
  let bloque: BloqueHorario;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    ds = app.get(DataSource);
    centro = await ds.getRepository(CentroMedico).save({
      nombre: 'Centro Telemedicina 05h',
      direccion: 'Calle Falsa 505',
    });
    medico = await ds.getRepository(Medico).save({
      nombreCompleto: 'Médico Telemedicina 05h',
      centroMedico: centro,
    });
    bloque = await ds.getRepository(BloqueHorario).save({
      medico,
      inicio: new Date('2030-03-01T10:00:00'),
      fin: new Date('2030-03-01T10:30:00'),
      estado: 'DISPONIBLE',
      modalidad: ModalidadAtencion.TELEMEDICINA,
    });
  });

  afterAll(async () => {
    await ds
      .getRepository(Reserva)
      .delete({ bloqueHorario: { id: bloque.id } });
    await ds.getRepository(BloqueHorario).delete(bloque.id);
    await ds.getRepository(Medico).delete(medico.id);
    await ds.getRepository(CentroMedico).delete(centro.id);
    await app.close();
  });

  it('como RECEPCION, reservar telemedicina con un motivo válido responde 403 y no crea la reserva', async () => {
    const token = jwt.sign(
      { sub: 1, rol: 'RECEPCION' },
      process.env.JWT_SECRETO!,
    );

    const respuesta = await request(app.getHttpServer())
      .post('/telemedicina/reservar')
      .set('Authorization', `Bearer ${token}`)
      .send({ bloqueHorarioId: bloque.id, motivo: 'control de seguimiento' });

    expect(respuesta.status).toBe(403);
    const reservas = await ds
      .getRepository(Reserva)
      .find({ where: { bloqueHorario: { id: bloque.id } } });
    expect(reservas).toHaveLength(0);
  });
});
