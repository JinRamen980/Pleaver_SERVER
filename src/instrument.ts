// Sentry는 다른 모듈보다 먼저 초기화해야 한다. main.ts의 첫 import로 유지할 것.
import * as Sentry from '@sentry/nestjs';

try {
  process.loadEnvFile();
} catch {
  // .env가 없으면 (배포 환경) 시스템 환경 변수를 그대로 쓴다.
}

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  });
}
