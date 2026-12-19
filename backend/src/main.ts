import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  // Pasted spreadsheet data (POST /datasets/paste) can be up to 10 MB, the
  // same cap as file uploads; the Express JSON default (100 KB) is too small.
  app.useBodyParser('json', { limit: '11mb' });
  app.useBodyParser('urlencoded', { limit: '11mb', extended: true });

  app.setGlobalPrefix('api');

  // DTO validation on every request (Lab 08: ValidationPipe + class-validator).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  app.enableCors({
    origin: config.get<string>('FRONTEND_URL', 'http://localhost:5173'),
    credentials: true,
  });

  const port = config.get<number>('PORT', 3000);
  await app.listen(port);
  console.log(`SYNAPSE backend running on http://localhost:${port}/api`);
}

bootstrap();
