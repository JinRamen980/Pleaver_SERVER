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

  /** 웹 프론트 주소. 인증·비밀번호 재설정 메일 링크에 쓴다 */
  WEB_APP_URL: z.url().default('http://localhost:5173'),

  // 소셜 로그인 (없으면 해당 수단은 503 OAUTH_PROVIDER_UNAVAILABLE)
  /** 쉼표로 여러 개 (웹·앱 클라이언트 ID). 첫 번째로 code 교환 */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  KAKAO_REST_API_KEY: z.string().optional(),
  KAKAO_CLIENT_SECRET: z.string().optional(),
  NAVER_CLIENT_ID: z.string().optional(),
  NAVER_CLIENT_SECRET: z.string().optional(),
  /** Sign in with Apple Services ID (웹). 쉼표로 여러 개 */
  APPLE_CLIENT_ID: z.string().optional(),

  // 메일 (SMTP_HOST가 없으면 발송하지 않고 로그만 남긴다)
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default('보글보글 <no-reply@pleaver.local>'),

  SENTRY_DSN: z.string().optional(),

  /**
   * 민감 정보(계좌번호·빌링키) 암호화 키. base64로 인코딩한 32바이트 (openssl rand -base64 32).
   * 없으면 서버는 뜨지만 암호화가 필요한 기능(입점 신청 정산 계좌 등)이 실패한다
   */
  DATA_ENCRYPTION_KEY: z
    .string()
    .refine(
      (value) => Buffer.from(value, 'base64').length === 32,
      'DATA_ENCRYPTION_KEY는 base64로 인코딩한 32바이트여야 합니다.',
    )
    .optional(),

  AWS_REGION: z.string().default('ap-northeast-2'),
  AWS_S3_BUCKET: z.string().optional(),
  AWS_CLOUDFRONT_DOMAIN: z.string().optional(),

  // PortOne V2 (본인인증 · 결제). 없으면 호출 시 503 PORTONE_UNAVAILABLE
  PORTONE_API_SECRET: z.string().optional(),
  /** 하위 상점을 쓸 때만 */
  PORTONE_STORE_ID: z.string().optional(),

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
