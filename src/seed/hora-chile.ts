// Historia 06d: horas de Chile sin depender de la zona del proceso.
// Intl trae las reglas de America/Santiago (horario de verano incluido).

export const ZONA_CHILE = 'America/Santiago';

const formatoChile = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA_CHILE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

// Fecha y hora "de reloj" en Chile de un instante (mes de 1 a 12).
function partesEnChile(instante: Date) {
  const partes = Object.fromEntries(
    formatoChile
      .formatToParts(instante)
      .filter((parte) => parte.type !== 'literal')
      .map((parte) => [parte.type, Number(parte.value)]),
  );
  return {
    anio: partes.year,
    mes: partes.month,
    dia: partes.day,
    hora: partes.hour,
    minuto: partes.minute,
    segundo: partes.second,
  };
}

// Cuánto va la hora de Chile adelante (negativo: atrás) de UTC en ese instante.
function desfaseChileMs(instante: Date) {
  const p = partesEnChile(instante);
  const relojComoUtc = Date.UTC(
    p.anio,
    p.mes - 1,
    p.dia,
    p.hora,
    p.minuto,
    p.segundo,
  );
  return relojComoUtc - Math.floor(instante.getTime() / 1000) * 1000;
}

// El instante en que es esa fecha y hora en Chile (mes de 1 a 12).
export function fechaHoraChile(
  anio: number,
  mes: number,
  dia: number,
  hora: number,
  minuto: number,
): Date {
  const relojComoUtc = Date.UTC(anio, mes - 1, dia, hora, minuto);
  // Dos pasadas: el desfase de la primera estimación puede ser el del otro
  // lado de un cambio de horario.
  const estimado = relojComoUtc - desfaseChileMs(new Date(relojComoUtc));
  return new Date(relojComoUtc - desfaseChileMs(new Date(estimado)));
}

// `hora:minuto` de Chile, `dias` días de calendario después del día de Chile
// de `base`. Sumar días de calendario (y no 24 horas) evita correrse en los
// cambios de horario.
export function fechaHoraChileDesde(
  base: Date,
  dias: number,
  hora: number,
  minuto: number,
): Date {
  const p = partesEnChile(base);
  const dia = new Date(Date.UTC(p.anio, p.mes - 1, p.dia + dias));
  return fechaHoraChile(
    dia.getUTCFullYear(),
    dia.getUTCMonth() + 1,
    dia.getUTCDate(),
    hora,
    minuto,
  );
}

// El día ('AAAA-MM-DD'), la hora y el minuto de Chile de un instante.
export function relojChile(instante: Date) {
  const p = partesEnChile(instante);
  const dia = `${p.anio}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`;
  return { dia, hora: p.hora, minuto: p.minuto };
}

// Medianoche de mañana en Chile, contado desde el día de Chile de `ahora`.
export function inicioDeMananaEnChile(ahora: Date): Date {
  const hoy = partesEnChile(ahora);
  // Date.UTC solo para sumar un día de calendario (cambio de mes o año).
  const manana = new Date(Date.UTC(hoy.anio, hoy.mes - 1, hoy.dia + 1));
  return fechaHoraChile(
    manana.getUTCFullYear(),
    manana.getUTCMonth() + 1,
    manana.getUTCDate(),
    0,
    0,
  );
}
