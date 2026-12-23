import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configurarApp } from './configurar-app';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  configurarApp(app);

  const port = Number(process.env.PORT ?? process.env.APP_PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
