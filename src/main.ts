import './instrument.js';

import { ConsoleLogger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { AppException } from './common/exceptions/app.exception.js';
import { ErrorCode } from './common/exceptions/error-code.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import { requestIdMiddleware } from './common/middlewares/request-id.middleware.js';
import type { Env } from './config/env.validation.js';
import { DiscordService } from './infra/discord/discord.service.js';
import { setupSwagger } from './config/swagger.js';
import { RedisIoAdapter } from './infra/websocket/redis-io.adapter.js';

async function bootstrap(): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new ConsoleLogger({
      json: isProduction,
      logLevels: isProduction
        ? ['log', 'warn', 'error', 'fatal']
        : ['log', 'warn', 'error', 'fatal', 'debug', 'verbose'],
    }),
  });
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const corsOrigins = config.get('CORS_ORIGINS', { infer: true });

  app.set('trust proxy', 1); // ALB 뒤에서 실제 클라이언트 IP 사용
  app.enableCors({ origin: corsOrigins, credentials: true });
  app.setGlobalPrefix('v1', { exclude: ['health', 'ready'] });
  app.use(requestIdMiddleware);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        const first = errors[0]?.constraints;
        const message = first ? Object.values(first)[0] : undefined;
        return new AppException(ErrorCode.INVALID_INPUT, message);
      },
    }),
  );
  app.useGlobalInterceptors(new LoggingInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter(app.get(DiscordService)));

  if (!isProduction) {
    setupSwagger(app); // /docs, /docs-json
  }

  const ioAdapter = new RedisIoAdapter(app, corsOrigins);
  await ioAdapter.connectToRedis(config.get('REDIS_URL', { infer: true }));
  app.useWebSocketAdapter(ioAdapter);

  app.enableShutdownHooks();

  // ALB idle timeout(60초)보다 길게 유지해 간헐적 502 방지
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');
}

await bootstrap();
