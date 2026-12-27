// Historia 06d: horas de Chile sin depender de la zona del proceso.

const HORA_MS = 60 * 60 * 1000;

// El instante en que es esa fecha y hora en Chile (mes de 1 a 12).
export function fechaHoraChile(
  anio: number,
  mes: number,
  dia: number,
  hora: number,
  minuto: number,
): Date {
  return new Date(Date.UTC(anio, mes - 1, dia, hora, minuto) + 3 * HORA_MS);
}
