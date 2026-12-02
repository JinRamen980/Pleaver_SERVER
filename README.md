# 🫧 보글보글 서버 (Pleaver_SERVER)

보호소의 동물들이 후원자에게 직접 근황을 보내는 **유기동물 보호소 후원 플랫폼**의 API · 채팅 서버입니다.

## 기술 스택

| 분류          | 기술                                                                     |
| ------------- | ------------------------------------------------------------------------ |
| 프레임워크    | NestJS 12 (TypeScript, ESM)                                              |
| DB · ORM      | PostgreSQL + Prisma 7 (`@prisma/adapter-pg`)                             |
| 캐시 · 실시간 | Redis (ioredis) — Pub/Sub, 답장 한도, 캐시                               |
| 작업 큐       | BullMQ (`@nestjs/bullmq`) — 푸시 발송, 영상 변환                         |
| 실시간 통신   | Socket.IO + Redis 어댑터 (`/v1/ws`)                                      |
| 인증          | JWT (`@nestjs/jwt`) — `JwtAuthGuard`, `RolesGuard`                       |
| 검증          | class-validator · class-transformer, 환경 변수는 zod                     |
| 에러 추적     | Sentry (`@sentry/nestjs`)                                                |
| 테스트        | Vitest + Supertest                                                       |
| 린트 · 포맷   | ESLint + Prettier, husky + lint-staged                                   |
| 인프라        | AWS (EC2 · RDS · ElastiCache · S3 · CloudFront), GitHub Actions + Docker |

## 시작하기

```bash
# 1. 의존성 설치 (postinstall에서 prisma generate 실행)
npm install

# 2. 환경 변수
cp .env.example .env
# JWT_ACCESS_SECRET 채우기: openssl rand -base64 32

# 3. 로컬 PostgreSQL · Redis 실행
docker compose up -d

# 4. DB 마이그레이션
npm run db:migrate

# 5. 개발 서버
npm run start:dev
```

- 헬스 체크: `GET http://localhost:3000/health`, `GET http://localhost:3000/ready` (DB · Redis 확인)
- API: `http://localhost:3000/v1/...`
- WebSocket: `ws://localhost:3000/v1/ws` (Socket.IO)

## 스크립트

| 명령                                   | 설명                            |
| -------------------------------------- | ------------------------------- |
| `npm run start:dev`                    | 개발 서버 (watch)               |
| `npm run build` / `npm run start:prod` | 빌드 / 빌드 결과 실행           |
| `npm run lint` / `npm run lint:fix`    | ESLint                          |
| `npm run format`                       | Prettier                        |
| `npm run typecheck`                    | 타입 검사                       |
| `npm test` / `npm run test:e2e`        | 단위 / e2e 테스트               |
| `npm run db:generate`                  | Prisma Client 생성              |
| `npm run db:migrate`                   | 마이그레이션 생성 · 적용 (개발) |
| `npm run db:deploy`                    | 마이그레이션 적용 (배포)        |
| `npm run db:studio`                    | Prisma Studio                   |

## 폴더 구조

```txt
src/
  main.ts                 # 부트스트랩 (전역 prefix /v1, ValidationPipe, 필터, WS 어댑터)
  instrument.ts           # Sentry 초기화 (main.ts의 첫 import)
  app.module.ts
  config/                 # 환경 변수 스키마 · 검증
  common/
    decorators/           # @CurrentUser, @Roles
    guards/               # JwtAuthGuard, RolesGuard
    filters/              # 전역 예외 필터 → { code, message }
    interceptors/         # 요청 로그
    middlewares/          # requestId
    exceptions/           # AppException, ErrorCode
    dto/                  # 커서 페이지네이션 등 공통 DTO
    types/ utils/
  infra/                  # 외부 연동 (Prisma, Redis, BullMQ, WebSocket, 이후 FCM · S3 · 스토어 결제)
  modules/                # 도메인 모듈 (API명세서 분류 하나 = 모듈 하나)
    auth/
    health/
  generated/prisma/       # Prisma Client (자동 생성, 커밋 안 함)
prisma/
  schema.prisma
  migrations/
```

도메인 모듈은 API명세서 분류를 따라 추가합니다: `auth`, `users`, `shelters`(보호소 입점), `animals`(보호 동물·입양), `sponsorships`(후원·결제), `chats`, `lives`, `emoticons`, `translations`, `posts`(커뮤니티), `reports` · `admin`, `media`(공통).

```txt
modules/chats/
  dto/
    create-message.dto.ts
    message-response.dto.ts
  chats.controller.ts
  chats.service.ts
  chats.repository.ts
  chats.gateway.ts        # WebSocket 이벤트
  chats.module.ts
  chats.service.spec.ts
```

## 핵심 규칙 요약

자세한 내용은 노션 **컨벤션 > Back-end** 문서를 따릅니다.

- **레이어**: Controller(요청·DTO·응답) → Service(비즈니스 로직·트랜잭션) → Repository(DB). 다른 모듈의 repository는 직접 쓰지 않고 service를 통해 접근.
- **API**: Base URL `/v1`, JSON `camelCase`, 커서 페이지네이션(`CursorPaginationQueryDto`, `CursorPage<T>`), 응답은 항상 응답 DTO로 변환.
- **ID**: `createId('usr')` → `usr_01J...` (접두사 + ULID)
- **에러**: `throw new AppException(ErrorCode.XXX)` 만 사용. 에러 코드는 `common/exceptions/error-code.ts`에서 관리. 응답 형식 `{ code, message }`.
- **인증**: `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(['SHELTER'])`, 사용자는 `@CurrentUser()`로만.
- **DB**: 테이블·컬럼은 snake_case(`@@map`/`@map`), 테이블명 복수형, 시간은 `Timestamptz`(UTC), 금액은 정수(원).
- **큐**: 이름은 `도메인-작업` (`infra/queue/queue.constants.ts`), 기본 3회 재시도.
- **WebSocket 이벤트**: `도메인.동작` (예: `chat.message`)
- **로그**: `console.log` 금지 → NestJS `Logger`. 토큰·비밀번호·전화번호·계좌번호는 로그에 남기지 않기.
- **환경 변수**: 추가 시 `src/config/env.validation.ts`와 `.env.example`에 함께 반영.

## Git · PR

- 브랜치: `feature/{API-30 | FN-14}-{설명}` → `develop`으로 PR (`main`은 배포)
- 커밋: `타입: 무엇을 했는지` (feat, fix, refactor, test, docs, chore, db)
- PR 제목: `[BE] feat: ...`, 리뷰어 1명 승인 + CI 통과 후 Squash merge
- 커밋 전 husky + lint-staged로 ESLint · Prettier 자동 실행
