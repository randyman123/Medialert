import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export function crearOpcionesBaseDatos(
  cfg: ConfigService,
): TypeOrmModuleOptions {
  return {
    type: 'mysql',
    host: cfg.get<string>('DB_HOST'),
    port: Number(cfg.get<string>('DB_PORT')),
    username: cfg.get<string>('DB_USER'),
    password: cfg.get<string>('DB_PASS'),
    database: cfg.get<string>('DB_NAME'),
    autoLoadEntities: true,
    synchronize: true, // por ahora TRUE para avanzar rápido
    dropSchema: false,
    // Todo en UTC: los DEFAULT CURRENT_TIMESTAMP de la base (UTC en TiDB y en
    // Docker) y las fechas que escribe el backend quedan en la misma zona.
    timezone: 'Z',
    ...(cfg.get<string>('DB_SSL') === 'true' && {
      ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    }),
  };
}
