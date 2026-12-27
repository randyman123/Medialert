import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, LoggerService } from '@nestjs/common';
import { App } from 'supertest/types';
import { DataSource, In } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';
import { BloqueHorario } from './../src/bloques-horarios/entities/bloques-horario.entity';
import { Medico } from './../src/medicos/entities/medico.entity';
import { Reserva } from './../src/reservas/entities/reserva.entity';
import { fijarVariableEntorno } from './fijar-variable-entorno';

// Helpers que comparten los e2e de la agenda demo (historia 06), en Chile
// (agenda-renovacion) y en UTC (hora-chile-utc).

// Los médicos que crea el seed (DEMO_SPECIALTIES en src/seed/datos-demo.ts).
export const MEDICOS_DEMO = [
  'Dr. Demo MediAlert',
  'Dra. Catalina Rojas',
  'Dr. Matías González',
  'Dra. Valentina Herrera',
  'Dr. Nicolás Fuentes',
  'Dra. Antonia Morales',
];

export const medicosDemo = (ds: DataSource) =>
  ds.getRepository(Medico).find({
    where: { nombreCompleto: In(MEDICOS_DEMO) },
  });

// Base compartida: otros e2e pueden haber creado la demo. Se borra
// (reservas → bloques → médicos); el seed la vuelve a crear si otro la usa.
export async function borrarDemo(ds: DataSource) {
  const idsMedicos = (await medicosDemo(ds)).map((medico) => medico.id);
  if (idsMedicos.length === 0) {
    return;
  }
  const reservas = await ds.getRepository(Reserva).find({
    where: { medico: { id: In(idsMedicos) } },
  });
  await ds.getRepository(Reserva).delete(reservas.map((reserva) => reserva.id));
  await ds
    .getRepository(BloqueHorario)
    .delete({ medico: { id: In(idsMedicos) } });
  await ds.getRepository(Medico).delete(idsMedicos);
}

// Arranca apps de prueba con AGENDA_RENOVACION_ENABLED fijado y las recuerda,
// para cerrarlas todas en el afterEach. Cerrar una app espera a que termine la
// renovación en curso (decisión b de la 06a).
export function crearArranqueDeApps() {
  const apps: INestApplication<App>[] = [];

  async function arrancarApp(
    renovacion: string | undefined,
    opciones: { logger?: LoggerService } = {},
  ) {
    fijarVariableEntorno('AGENDA_RENOVACION_ENABLED', renovacion);
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = moduleFixture.createNestApplication<INestApplication<App>>();
    if (opciones.logger) {
      app.useLogger(opciones.logger);
    }
    configurarApp(app);
    await app.init();
    apps.push(app);
    return app;
  }

  async function cerrarApp(app: INestApplication<App>) {
    await app.close();
    apps.splice(apps.indexOf(app), 1);
  }

  async function cerrarTodas() {
    for (const app of [...apps]) {
      await cerrarApp(app);
    }
  }

  return { arrancarApp, cerrarApp, cerrarTodas };
}
