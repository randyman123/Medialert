export enum RolUsuario {
  ADMIN = 'ADMIN',
  RECEPCION = 'RECEPCION',
  MEDICO = 'MEDICO',
  PACIENTE = 'PACIENTE',
}

// Personal autorizado de la clínica.
export const ROLES_PERSONAL = [RolUsuario.ADMIN, RolUsuario.RECEPCION] as const;
