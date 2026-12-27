import { ModalidadAtencion } from '../common/enums/modalidad-atencion.enum';
import { inicioDeMananaEnChile } from './hora-chile';

// Datos de la demo que usan el seed y la renovación de la agenda (historia 06).

export interface DemoSpecialtyDefinition {
  nombre: string;
  medicos: string[];
}

export interface DemoBlockTemplate {
  hora: number;
  minuto: number;
  modalidad: ModalidadAtencion;
}

export const DEMO_SPECIALTIES: DemoSpecialtyDefinition[] = [
  {
    nombre: 'Medicina General',
    medicos: ['Dr. Demo MediAlert', 'Dra. Catalina Rojas'],
  },
  {
    nombre: 'Pediatría',
    medicos: ['Dr. Matías González'],
  },
  {
    nombre: 'Cardiología',
    medicos: ['Dra. Valentina Herrera'],
  },
  {
    nombre: 'Dermatología',
    medicos: ['Dr. Nicolás Fuentes'],
  },
  {
    nombre: 'Psicología',
    medicos: ['Dra. Antonia Morales'],
  },
];

export const DEMO_BLOCK_TEMPLATES: DemoBlockTemplate[] = [
  { hora: 9, minuto: 0, modalidad: ModalidadAtencion.PRESENCIAL },
  { hora: 9, minuto: 30, modalidad: ModalidadAtencion.PRESENCIAL },
  { hora: 10, minuto: 0, modalidad: ModalidadAtencion.PRESENCIAL },
  { hora: 10, minuto: 30, modalidad: ModalidadAtencion.PRESENCIAL },
  { hora: 11, minuto: 0, modalidad: ModalidadAtencion.PRESENCIAL },
  { hora: 11, minuto: 30, modalidad: ModalidadAtencion.PRESENCIAL },
  { hora: 14, minuto: 0, modalidad: ModalidadAtencion.PRESENCIAL },
  { hora: 14, minuto: 30, modalidad: ModalidadAtencion.PRESENCIAL },
  { hora: 15, minuto: 0, modalidad: ModalidadAtencion.TELEMEDICINA },
  { hora: 15, minuto: 30, modalidad: ModalidadAtencion.TELEMEDICINA },
  { hora: 16, minuto: 0, modalidad: ModalidadAtencion.TELEMEDICINA },
  { hora: 16, minuto: 30, modalidad: ModalidadAtencion.TELEMEDICINA },
];

export const DEMO_DAYS_AHEAD = 14;

// Mañana a medianoche en Chile, sin depender de la zona del proceso (06d).
export function obtenerInicioAgenda() {
  return inicioDeMananaEnChile(new Date());
}
