import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { Medico } from '../medicos/entities/medico.entity';
import { BloqueHorario } from '../bloques-horarios/entities/bloques-horario.entity';
import { ModalidadAtencion } from '../common/enums/modalidad-atencion.enum';
import {
  DEMO_BLOCK_TEMPLATES,
  DEMO_DAYS_AHEAD,
  DEMO_SPECIALTIES,
  obtenerInicioAgenda,
} from './datos-demo';

interface DemoBlockCandidate {
  medico: Medico;
  inicio: Date;
  fin: Date;
  modalidad: ModalidadAtencion;
}

// Genera los bloques de la agenda demo (desde mañana y por 14 días) y la
// renueva al arrancar (historia 06). La usa también el seed.
@Injectable()
export class AgendaDemoService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(AgendaDemoService.name);
  private renovacionEnCurso: Promise<void> | null = null;
  // El interruptor se lee una vez, al crear el servicio: vale lo que tenía la
  // configuración al arrancar. Apaga el arranque y la tarea diaria; solo
  // 'false' apaga.
  private readonly renovacionApagada: boolean;

  constructor(
    @InjectRepository(Medico)
    private readonly medicosRepo: Repository<Medico>,

    @InjectRepository(BloqueHorario)
    private readonly bloquesRepo: Repository<BloqueHorario>,

    configService: ConfigService,
  ) {
    this.renovacionApagada =
      configService.get<string>('AGENDA_RENOVACION_ENABLED') === 'false';
  }

  // No se espera: la primera visita tras despertar en Render no debe esperar
  // a la renovación. Al cerrar la app sí se espera (onModuleDestroy).
  // Encendida salvo que AGENDA_RENOVACION_ENABLED sea exactamente 'false'.
  onApplicationBootstrap() {
    if (this.renovacionApagada) {
      return;
    }

    void this.renovarConAviso();
  }

  async onModuleDestroy() {
    await this.esperarRenovacionEnCurso();
  }

  // La usan el cierre de la app y el seed (para no cruzarse con la renovación).
  // Si la renovación falló ya quedó el warning: aquí solo se espera.
  async esperarRenovacionEnCurso() {
    await this.renovacionEnCurso?.catch(() => undefined);
  }

  // Tarea diaria (06b): cubre el caso de que la app pase días despierta.
  // A las 03:15 de Chile y no a medianoche, que es cuando cambia el horario.
  @Cron('15 3 * * *', {
    name: 'renovar-agenda-demo',
    timeZone: 'America/Santiago',
  })
  renovarAgendaDiaria(): Promise<void> {
    if (this.renovacionApagada) {
      return Promise.resolve();
    }

    return this.renovarConAviso();
  }

  // Arranque y tarea diaria: si la renovación falla, queda un warning en el
  // log y la app sigue.
  private renovarConAviso(): Promise<void> {
    return this.renovarAgendaDemo().catch((error: unknown) => {
      const detalle = error instanceof Error ? error.message : String(error);
      this.logger.warn(`No se pudo renovar la agenda demo: ${detalle}`);
    });
  }

  // Candado en memoria (06b): si ya hay una renovación en curso, se devuelve
  // esa misma promesa en vez de correr otra. Al terminar, bien o mal, se suelta.
  renovarAgendaDemo(): Promise<void> {
    if (!this.renovacionEnCurso) {
      this.renovacionEnCurso = this.completarAgendaDeMedicosDemo().finally(
        () => {
          this.renovacionEnCurso = null;
        },
      );
    }
    return this.renovacionEnCurso;
  }

  // Completa los bloques que falten de los médicos demo que ya existan.
  // No crea médicos, usuarios ni reservas.
  private async completarAgendaDeMedicosDemo() {
    const nombres = DEMO_SPECIALTIES.flatMap((item) => item.medicos);
    const medicos = await this.medicosRepo.find({
      where: { nombreCompleto: In(nombres) },
    });

    if (medicos.length === 0) {
      return;
    }

    await this.completarBloquesDemo(medicos);
  }

  async completarBloquesDemo(medicos: Medico[]) {
    const fechaInicio = obtenerInicioAgenda();
    const fechaFin = new Date(fechaInicio);
    fechaFin.setDate(fechaFin.getDate() + DEMO_DAYS_AHEAD);
    fechaFin.setMilliseconds(fechaFin.getMilliseconds() - 1);

    const bloquesPorMedico = new Map<number, BloqueHorario[]>();

    let creados = 0;
    let reutilizados = 0;
    let totalPresencialesDisponibles = 0;
    let totalTelemedicinaDisponibles = 0;

    for (const medico of medicos) {
      const candidatos = this.construirBloquesParaMedico(medico, fechaInicio);
      const existentes = await this.bloquesRepo.find({
        where: {
          medico: { id: medico.id },
          inicio: Between(fechaInicio, fechaFin),
        },
        relations: { medico: true },
        order: { inicio: 'ASC' },
      });

      const existentesPorClave = new Map(
        existentes.map((item) => [this.getBlockKey(item), item]),
      );

      const bloquesMedico: BloqueHorario[] = [];

      for (const candidato of candidatos) {
        const key = this.getBlockKey(candidato);
        const existente = existentesPorClave.get(key);

        if (existente) {
          reutilizados += 1;
          bloquesMedico.push(existente);
          continue;
        }

        const nuevo = this.bloquesRepo.create({
          medico,
          inicio: candidato.inicio,
          fin: candidato.fin,
          estado: 'DISPONIBLE',
          modalidad: candidato.modalidad,
        });

        const guardado = await this.bloquesRepo.save(nuevo);
        creados += 1;
        bloquesMedico.push(guardado);
      }

      bloquesMedico.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
      bloquesPorMedico.set(medico.id, bloquesMedico);
    }

    for (const bloques of bloquesPorMedico.values()) {
      for (const bloque of bloques) {
        if (bloque.estado !== 'DISPONIBLE') {
          continue;
        }

        if (bloque.modalidad === ModalidadAtencion.PRESENCIAL) {
          totalPresencialesDisponibles += 1;
        } else {
          totalTelemedicinaDisponibles += 1;
        }
      }
    }

    return {
      creados,
      reutilizados,
      totalPresencialesDisponibles,
      totalTelemedicinaDisponibles,
      bloquesPorMedico,
    };
  }

  private construirBloquesParaMedico(
    medico: Medico,
    fechaInicio: Date,
  ): DemoBlockCandidate[] {
    const bloques: DemoBlockCandidate[] = [];

    for (let dia = 0; dia < DEMO_DAYS_AHEAD; dia += 1) {
      for (const template of DEMO_BLOCK_TEMPLATES) {
        const inicio = new Date(fechaInicio);
        inicio.setDate(fechaInicio.getDate() + dia);
        inicio.setHours(template.hora, template.minuto, 0, 0);

        const fin = new Date(inicio);
        fin.setMinutes(fin.getMinutes() + 30);

        bloques.push({
          medico,
          inicio,
          fin,
          modalidad: template.modalidad,
        });
      }
    }

    return bloques;
  }

  private getBlockKey(block: {
    inicio: Date;
    fin: Date;
    modalidad: ModalidadAtencion;
  }) {
    return `${block.inicio.toISOString()}|${block.fin.toISOString()}|${block.modalidad}`;
  }
}
