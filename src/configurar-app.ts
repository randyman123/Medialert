import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { ZONA_CHILE } from './seed/hora-chile';

// Configuración de la app que comparten main.ts y los e2e, para que los tests
// se comporten como producción (por ejemplo, 400 y no 500 con un body inválido).

const logger = new Logger('CORS');
const loggerProxy = new Logger('Proxy');
const loggerSwagger = new Logger('Swagger');
const loggerZona = new Logger('Zona horaria');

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

// Cuántos proxies hay delante de la app, para leer la IP real del cliente en
// X-Forwarded-For. Sin la variable, o si no es válida, no se confía en ninguno.
function obtenerSaltosDeProxy() {
  const valor = process.env.TRUST_PROXY_SALTOS?.trim();

  if (!valor) {
    // Render define RENDER_EXTERNAL_URL sola: ahí, sin la variable, todos los
    // usuarios comparten el límite de intentos de login.
    if (process.env.RENDER_EXTERNAL_URL) {
      loggerProxy.warn(
        'TRUST_PROXY_SALTOS no está configurada y la app corre en Render (RENDER_EXTERNAL_URL). Se usa 0: todos los usuarios comparten el límite de intentos de login. Mide los proxies de Render y configura la variable.',
      );
    }
    return 0;
  }

  if (!/^\d+$/.test(valor)) {
    loggerProxy.warn(
      `TRUST_PROXY_SALTOS debe ser un entero de 0 en adelante y vale "${valor}". Se usa 0: no se confía en ningún proxy.`,
    );
    return 0;
  }

  return Number(valor);
}

// Swagger muestra el mapa completo de rutas (/api, /api-json y /api-yaml):
// solo se enciende a propósito, con SWAGGER_ENABLED=true exacto.
function configurarSwagger(app: INestApplication) {
  if (process.env.SWAGGER_ENABLED !== 'true') {
    return;
  }

  loggerSwagger.warn(
    'Swagger encendido en /api (SWAGGER_ENABLED=true). No lo dejes encendido en producción.',
  );

  const config = new DocumentBuilder()
    .setTitle('MediAlert API')
    .setDescription('Plataforma de reservas médicas')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);
}

// Historia 06d: la agenda, los médicos, las especialidades y el pastillero
// todavía usan la hora local del proceso. Si no es la de Chile, se avisa.
function avisarSiLaZonaNoEsChile() {
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (zona !== ZONA_CHILE) {
    loggerZona.warn(
      `El proceso corre en la zona ${zona} y no en ${ZONA_CHILE}: revisa la variable TZ. Las horas que usan la zona local se correrán.`,
    );
  }
}

export function configurarApp(app: INestApplication) {
  avisarSiLaZonaNoEsChile();

  // Cabeceras de seguridad estándar. Va primero: en Express un middleware solo
  // corre para las rutas registradas después de él (Swagger se registra al final).
  app.use(helmet());

  (app as NestExpressApplication).set('trust proxy', obtenerSaltosDeProxy());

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

  configurarSwagger(app);
}
