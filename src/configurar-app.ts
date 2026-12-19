import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { NestExpressApplication } from '@nestjs/platform-express';

// Configuración de la app que comparten main.ts y los e2e, para que los tests
// se comporten como producción (por ejemplo, 400 y no 500 con un body inválido).

const logger = new Logger('CORS');

const LOCAL_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

function normalizarOrigin(value: string) {
  try {
    return new URL(value).origin;
  } catch {
    return value.trim();
  }
}

function obtenerCorsOrigins() {
  const envOrigins =
    process.env.CORS_ORIGINS?.split(',')
      .map((origin) => normalizarOrigin(origin))
      .filter(Boolean) ?? [];

  const selfOrigins = [
    process.env.RENDER_EXTERNAL_URL,
    process.env.BACKEND_PUBLIC_URL,
  ]
    .filter(Boolean)
    .map((origin) => normalizarOrigin(origin!));

  return [...new Set([...LOCAL_CORS_ORIGINS, ...selfOrigins, ...envOrigins])];
}

export function configurarApp(app: INestApplication) {
  // Cuántos proxies hay delante de la app, para leer la IP real del cliente en
  // X-Forwarded-For. Sin la variable no se confía en ninguno.
  (app as NestExpressApplication).set(
    'trust proxy',
    Number(process.env.TRUST_PROXY_SALTOS ?? 0),
  );

  app.enableCors({
    origin: (origin, callback) => {
      const allowedOrigins = obtenerCorsOrigins();

      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      logger.warn(`Origen no permitido por CORS: ${origin}`);
      callback(null, false);
    },
    credentials: true,
  } satisfies CorsOptions);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
}
