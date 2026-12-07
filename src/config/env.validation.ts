import type { StringValue } from 'ms';
import { z } from 'zod';

/**
 * 환경 변수 스키마. 서버 시작 시 검증하며, 필수 값이 빠지면 서버가 뜨지 않는다.
 * 외부 연동 키는 해당 기능을 개발할 때 optional → 필수로 바꾼다.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),

  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET은 32자 이상이어야 합니다.'),
  JWT_ACCESS_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, 'JWT_ACCESS_EXPIRES_IN은 30m, 1h 같은 형식이어야 합니다.')
    .default('30m')
    .transform((value) => value as StringValue),

  SENTRY_DSN: z.string().optional(),

  // Discord 웹훅 (비우면 비활성)
  DISCORD_ERROR_WEBHOOK_URL: z.url().or(z.literal('')).optional(),
  DISCORD_EVENT_WEBHOOK_URL: z.url().or(z.literal('')).optional(),

  AWS_REGION: z.string().default('ap-northeast-2'),
  AWS_S3_BUCKET: z.string().optional(),
  AWS_CLOUDFRONT_DOMAIN: z.string().optional(),

  FCM_PROJECT_ID: z.string().optional(),
  FCM_CLIENT_EMAIL: z.string().optional(),
  FCM_PRIVATE_KEY: z.string().optional(),

  APPLE_IAP_BUNDLE_ID: z.string().optional(),
  APPLE_IAP_ISSUER_ID: z.string().optional(),
  APPLE_IAP_KEY_ID: z.string().optional(),
  APPLE_IAP_PRIVATE_KEY: z.string().optional(),
  GOOGLE_PLAY_PACKAGE_NAME: z.string().optional(),
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;
