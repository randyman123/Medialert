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
    });
  });
});
