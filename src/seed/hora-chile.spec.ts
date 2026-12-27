import { fechaHoraChile, inicioDeMananaEnChile } from './hora-chile';

// Historia 06d: las horas de Chile se calculan con Intl, sin depender de la
// zona del proceso. Los instantes esperados van en UTC (Z).
describe('hora-chile', () => {
  it('el 10-01-2027 a las 09:00 de Chile (verano, UTC−3) es 12:00Z', () => {
    expect(fechaHoraChile(2027, 1, 10, 9, 0).toISOString()).toBe(
      '2027-01-10T12:00:00.000Z',
    );
  });

  it('el 10-06-2027 a las 09:00 de Chile (invierno, UTC−4) es 13:00Z', () => {
    expect(fechaHoraChile(2027, 6, 10, 9, 0).toISOString()).toBe(
      '2027-06-10T13:00:00.000Z',
    );
  });

  // En Chile el cambio de horario es a medianoche: ese día ya es UTC−3.
  it('el día del cambio de horario (05-09-2027) las 09:00 de Chile son 12:00Z', () => {
    expect(fechaHoraChile(2027, 9, 5, 9, 0).toISOString()).toBe(
      '2027-09-05T12:00:00.000Z',
    );
  });

  // El borde del día: a las 23:30 de Chile en UTC ya es el día siguiente.
  it('mañana en Chile, desde el 25-12 a las 23:30 de Chile (02:30Z del 26), es el 26-12 a las 00:00 de Chile', () => {
    const ahora = new Date('2026-12-26T02:30:00.000Z');

    expect(inicioDeMananaEnChile(ahora).toISOString()).toBe(
      '2026-12-26T03:00:00.000Z',
    );
  });
});
