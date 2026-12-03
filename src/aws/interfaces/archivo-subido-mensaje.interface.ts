export interface ArchivoSubidoMensaje {
  tipo: 'ARCHIVO_CLINICO_SUBIDO';
  archivoId: string;
  pacienteId: string;
  rutaRelativa: string;
  fecha: string;
}
