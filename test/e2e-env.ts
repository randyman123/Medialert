import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Variables de entorno para los tests e2e.
 *
 * Se asignan SIEMPRE (pisando lo que venga de la shell), porque ConfigModule
 * da prioridad a process.env sobre el archivo .env. Así el e2e nunca apunta
 * a la base de desarrollo ni a servicios externos reales, tenga lo que tenga
 * el .env local.
 *
 * Las credenciales de MySQL son las de docker-compose.yml (solo locales).
 */
export const BASE_DATOS_TEST = 'medialert_test';

const variablesE2e: Record<string, string> = {
  NODE_ENV: 'test',

  // Sin TZ aquí: Jest le da a cada archivo de test una copia de process.env,
  // y cambiar TZ en esa copia NO cambia la zona del proceso (historia 06d).
  // La zona se fija al lanzar Jest: "test:e2e" con America/Santiago (como
  // Render) y "test:e2e:utc" con UTC, en package.json.

  // MySQL de docker-compose, pero en una base separada
  DB_HOST: 'localhost',
  DB_PORT: '3307',
  DB_USER: 'medialert_user',
  DB_PASS: 'medialert_pass',
  DB_NAME: BASE_DATOS_TEST,
  DB_SSL: 'false', // el MySQL de Docker no usa SSL, aunque el .env local diga otra cosa
  // Sin SSL, mysql2 3.26+ solo pide la clave pública del servidor si se permite (07d)
  DB_PERMITIR_CLAVE_PUBLICA: 'true',

  JWT_SECRETO: 'secreto-solo-para-e2e',
  JWT_EXPIRA: '1h',

  // AWS falso: sin estas variables S3Service se desactiva (la app arranca igual); no se conecta al arrancar
  AWS_REGION: 'us-east-1',
  AWS_ENDPOINT: 'http://localhost:4566',
  AWS_ACCESS_KEY_ID: 'test',
  AWS_SECRET_ACCESS_KEY: 'test',
  AWS_S3_BUCKET: 'medialert-e2e',

  // Proveedores externos siempre en mock
  WHATSAPP_ENABLED: 'false',
  WHATSAPP_PROVIDER: 'mock',
  TELEMEDICINA_VIDEO_PROVIDER: 'mock',
  TELEMEDICINA_VIDEO_AUTO_CREATE: 'true',

  SEED_BOOTSTRAP_ENABLED: 'false',

  // Sin renovación de la agenda demo al arrancar: así los demás e2e no la
  // pagan en cada arranque. Los tests de la historia 06 la encienden.
  AGENDA_RENOVACION_ENABLED: 'false',

  // Archivos subidos en una carpeta temporal, no en storage/
  STORAGE_BASE_DIR: join(tmpdir(), 'medialert-e2e-storage'),
};

Object.assign(process.env, variablesE2e);
