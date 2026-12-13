import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configurarApp } from './configurar-app';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  configurarApp(app);

  const config = new DocumentBuilder()
    .setTitle('MediAlert API')
    .setDescription('Plataforma de reservas médicas')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  const port = Number(process.env.PORT ?? process.env.APP_PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

bootstrap();
