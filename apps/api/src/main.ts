import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { publicLimit } from './http/public-limit.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use('/experiences', publicLimit());
  app.enableCors({
    origin: process.env.WEB_ORIGIN?.split(',').map((origin) => origin.trim()) ?? ['http://localhost:3000'],
  });
  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
