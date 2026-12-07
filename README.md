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
- API 문서(Swagger): `http://localhost:3000/docs`, OpenAPI JSON: `http://localhost:3000/docs-json` — `NODE_ENV=production`에서는 열리지 않음

## API 문서 (Swagger)

- DTO 스키마는 Nest CLI swagger 플러그인(`nest-cli.json`)이 class-validator 데코레이터와 JSDoc 주석으로 자동 생성합니다. 프로퍼티 위 `/** 설명 */` 주석이 문서 설명이 되고, 컨트롤러 메서드 주석은 API 요약이 됩니다. (플러그인은 `nest build` / `nest start`에서만 동작하며 Vitest에는 적용되지 않습니다.)
- 공통 도구:
  - `@ApiCursorPageResponse(ItemResponseDto)` — 커서 페이지 응답(`items`, `nextCursor`, `hasNext`)
  - `@ApiErrorResponse(ErrorCode.UNAUTHORIZED, ErrorCode.SHELTER_NOT_FOUND)` — 에러 코드를 상태 코드별 `{ code, message }` 예시로
  - `@ApiBearerAuth()` — 토큰이 필요한 컨트롤러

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

## CI (GitHub Actions)

`develop` · `main` 대상 PR과 push마다 `.github/workflows/ci.yml`이 실행됩니다.

1. `check` 잡 — PostgreSQL 17 · Redis 7 서비스 컨테이너를 띄우고 순서대로 실행
   - lint → format 검사 → typecheck
   - `prisma migrate deploy` — 마이그레이션이 빈 DB에 적용되는지 확인
   - 마이그레이션 드리프트 검사 — `prisma migrate diff --from-migrations ... --to-schema ... --exit-code`로 `schema.prisma`와 마이그레이션이 일치하는지 확인 (shadow DB: `SHADOW_DATABASE_URL`). 실패하면 `npm run db:migrate -- --name <이름>`으로 마이그레이션을 만들어 커밋
   - 단위 테스트 → e2e 테스트 → 빌드
   - Swagger 플러그인 스모크 검사 — 빌드된 앱(`node dist/main.js`)을 띄워 `/docs-json`에 플러그인이 만든 스키마가 있는지 `scripts/check-swagger-docs.mjs`로 확인
2. `docker` 잡 — `check` 통과 후 Docker 이미지 빌드

PR 제목 · 커밋 메시지 규칙은 별도 `PR 규칙 검사` 워크플로우가 검사합니다.

## 폴더 구조

```txt
src/
  main.ts                 # 부트스트랩 (전역 prefix /v1, ValidationPipe, 필터, WS 어댑터)
  instrument.ts           # Sentry 초기화 (main.ts의 첫 import)
  app.module.ts
  config/                 # 환경 변수 스키마 · 검증, Swagger 설정
  common/
    decorators/           # @CurrentUser, @Roles, Swagger 응답 데코레이터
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

- 작업 전 **이슈 먼저** 생성 (`.github/ISSUE_TEMPLATE`, 제목 `[타입] 제목`, 담당자·라벨 필수)
- 브랜치: `feature/{이슈번호}-{설명}` → `develop`으로 PR (`main`은 배포, `hotfix/*`만 `main`으로)
- 커밋: 작은 단위로 `타입: 무엇을 했는지` (feat, fix, refactor, test, docs, chore, db) — `commit-msg` 훅이 검사
- PR 제목: `[타입] 무엇을 했는지` (예: `[feat] 보호소 입점 신청 기능 구현`), PR 템플릿 · `closes #이슈` · 담당자 · 리뷰어 · 라벨 필수 — `PR 규칙 검사` 워크플로우가 검사
- 리뷰: 코멘트 머리말 `[필수]` `[제안]` `[질문]` `[칭찬]`
- 리뷰 반영: 반영하면 커밋 해시를 답글로 달고 resolve, 반영하지 않으면 이유를 답글로 (resolve는 리뷰어가)
- 리뷰어 1명 승인 + CI 통과 후 Squash merge, `develop` 머지 시 연결된 이슈 자동 닫힘
- 커밋 전 husky + lint-staged로 ESLint · Prettier 자동 실행

### Claude Code 하네스

`.claude/`에 위 과정을 자동화하는 스킬·에이전트가 있습니다. Claude에게 "~ 구현해줘", "PR 올려줘", "#12 리뷰해줘", "리뷰 반영해줘"처럼 요청하면 `pleaver-workflow` 스킬이 이슈 생성부터 리뷰 반영까지 위 규칙대로 진행합니다.

| 스킬               | 역할                                        |
| ------------------ | ------------------------------------------- |
| `pleaver-workflow` | 전체 흐름 오케스트레이터                    |
| `code-convention`  | NestJS 코드 컨벤션                          |
| `git-commit`       | 커밋 단위 · 메시지 · 브랜치                 |
| `github-issue`     | 이슈 생성 (`scripts/create-issue.sh`)       |
| `github-pr`        | PR 생성 (`scripts/create-pr.sh`)            |
| `pr-review`        | 코드리뷰 등록 (`scripts/post-review.mjs`)   |
| `review-response`  | 리뷰 답글 · resolve (`scripts/threads.mjs`) |
