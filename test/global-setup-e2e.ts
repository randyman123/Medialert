import { createConnection } from 'mysql2/promise';
import { BASE_DATOS_TEST } from './e2e-env';

/**
 * Se ejecuta una vez antes de todos los e2e.
 * Borra y recrea la base de test para partir siempre de cero, y da permisos
 * al usuario de la app. TypeORM (synchronize: true) crea las tablas al arrancar.
 *
 * Usa root de docker-compose.yml; se puede cambiar con E2E_DB_ROOT_PASS.
 */
export default async function prepararBaseDeTest(): Promise<void> {
  // Protección: nunca borrar una base que no sea de test
  if (!/^[a-z0-9_]+_test$/.test(BASE_DATOS_TEST)) {
    throw new Error(
      `Me niego a recrear "${BASE_DATOS_TEST}": el nombre debe terminar en _test`,
    );
  }

  const conexion = await createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: 'root',
    password: process.env.E2E_DB_ROOT_PASS ?? 'rootpass',
    allowPublicKeyRetrieval: process.env.DB_PERMITIR_CLAVE_PUBLICA === 'true',
  }).catch((error: Error) => {
    throw new Error(
      `No pude conectar a MySQL (${process.env.DB_HOST}:${process.env.DB_PORT}). ` +
        `¿Está corriendo "docker compose up -d"? Detalle: ${error.message}`,
    );
  });

  try {
    await conexion.query(`DROP DATABASE IF EXISTS \`${BASE_DATOS_TEST}\``);
    await conexion.query(`CREATE DATABASE \`${BASE_DATOS_TEST}\``);
    await conexion.query(
      `GRANT ALL PRIVILEGES ON \`${BASE_DATOS_TEST}\`.* TO ?@'%'`,
      [process.env.DB_USER],
    );
  } finally {
    await conexion.end();
  }
}
