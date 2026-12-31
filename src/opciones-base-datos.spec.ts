import { ConfigService } from '@nestjs/config';
import { crearOpcionesBaseDatos } from './opciones-base-datos';

const VARIABLES_BASE = {
  DB_HOST: 'db.ejemplo.local',
  DB_PORT: '4000',
  DB_USER: 'usuario_demo',
  DB_PASS: 'clave_demo',
  DB_NAME: 'medialert',
};

describe('crearOpcionesBaseDatos', () => {
  it('sin DB_SSL, arma la conexión como hoy y sin ssl', () => {
    const config = new ConfigService(VARIABLES_BASE);

    const opciones = crearOpcionesBaseDatos(config);

    expect(opciones).toEqual({
      type: 'mysql',
      host: 'db.ejemplo.local',
      port: 4000,
      username: 'usuario_demo',
      password: 'clave_demo',
      database: 'medialert',
      autoLoadEntities: true,
      synchronize: true,
      dropSchema: false,
      timezone: 'Z',
    });
  });

  it("la conexión usa UTC (timezone 'Z')", () => {
    const config = new ConfigService(VARIABLES_BASE);

    const opciones = crearOpcionesBaseDatos(config);

    expect(opciones).toMatchObject({ timezone: 'Z' });
  });

  it('con DB_SSL=true, pide SSL y rechaza certificados no válidos', () => {
    const config = new ConfigService({ ...VARIABLES_BASE, DB_SSL: 'true' });

    const opciones = crearOpcionesBaseDatos(config);

    expect(opciones).toMatchObject({
      ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    });
  });

  it.each(['TRUE', '1'])(
    "con DB_SSL distinto de 'true' (%s), no usa ssl",
    (valor) => {
      const config = new ConfigService({ ...VARIABLES_BASE, DB_SSL: valor });

      const opciones = crearOpcionesBaseDatos(config);

      expect(opciones).not.toHaveProperty('ssl');
    },
  );

  it('con DB_PERMITIR_CLAVE_PUBLICA=true y sin SSL, permite pedir la clave pública', () => {
    const config = new ConfigService({
      ...VARIABLES_BASE,
      DB_PERMITIR_CLAVE_PUBLICA: 'true',
    });

    const opciones = crearOpcionesBaseDatos(config);

    // TypeORM le pasa a mysql2 lo que va dentro de "extra"
    expect(opciones).toMatchObject({
      extra: { allowPublicKeyRetrieval: true },
    });
  });

  it.each(['TRUE', '1', 'false', ''])(
    "con DB_PERMITIR_CLAVE_PUBLICA distinto de 'true' (%j), no lo permite",
    (valor) => {
      const config = new ConfigService({
        ...VARIABLES_BASE,
        DB_PERMITIR_CLAVE_PUBLICA: valor,
      });

      const opciones = crearOpcionesBaseDatos(config);

      expect(opciones).not.toHaveProperty('extra');
    },
  );

  it('con DB_SSL=true, no lo permite aunque DB_PERMITIR_CLAVE_PUBLICA sea true, y sigue pidiendo SSL', () => {
    const config = new ConfigService({
      ...VARIABLES_BASE,
      DB_SSL: 'true',
      DB_PERMITIR_CLAVE_PUBLICA: 'true',
    });

    const opciones = crearOpcionesBaseDatos(config);

    expect(opciones).toMatchObject({
      ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    });
    expect(opciones).not.toHaveProperty('extra');
  });
});
