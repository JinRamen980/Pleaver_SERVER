import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from './config/env.validation.js';
import { DiscordModule } from './infra/discord/discord.module.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { QueueModule } from './infra/queue/queue.module.js';
import { RedisModule } from './infra/redis/redis.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthModule } from './modules/health/health.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validationSchema: envSchema }),

    // infra
    PrismaModule,
    RedisModule,
    QueueModule,
    DiscordModule,

    // modules (API명세서 분류 하나 = 모듈 하나)
    HealthModule,
    AuthModule,
  ],
})
export class AppModule {}
