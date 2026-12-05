import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from './config/env.validation.js';
import { CryptoModule } from './infra/crypto/crypto.module.js';
import { MailModule } from './infra/mail/mail.module.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { QueueModule } from './infra/queue/queue.module.js';
import { RedisModule } from './infra/redis/redis.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DevicesModule } from './modules/devices/devices.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { IdentityVerificationsModule } from './modules/identity-verifications/identity-verifications.module.js';
import { InquiriesModule } from './modules/inquiries/inquiries.module.js';
import { MediaModule } from './modules/media/media.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { SheltersModule } from './modules/shelters/shelters.module.js';
import { CommunityModule } from './modules/community/community.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validationSchema: envSchema }),

    // infra
    PrismaModule,
    RedisModule,
    QueueModule,
    MailModule,
    CryptoModule,

    // modules (API명세서 분류 하나 = 모듈 하나)
    HealthModule,
    AuthModule,
    UsersModule,
    MediaModule,
    DevicesModule,
    NotificationsModule,
    InquiriesModule,
    IdentityVerificationsModule,
    SheltersModule,
    CommunityModule,
  ],
})
export class AppModule {}
