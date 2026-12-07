---
name: code-convention
description: Code conventions of the Bogeulbogeul (Pleaver) NestJS server — module structure, layer roles (controller/service/repository/gateway), naming, DTO and validation, AppException/ErrorCode, auth guards, Prisma and DB rules, payments and settlement, BullMQ queues, WebSocket events, logging, env vars, tests. ALWAYS read this before creating, changing or reviewing a module, controller, service, repository, DTO, gateway, queue, Prisma model or migration in this repo, and when asked "where does this go?" or "how do I name this?". Also use for refactors and review rework.
---

# Bogeulbogeul server code conventions

Source of truth: Notion "컨벤션 > Back-end". This is how it is applied in this repo. ESLint, Prettier and TypeScript check part of it — always run:

```bash
npm run lint && npm run typecheck && npm test
```

The rest (layering, naming, error/auth/DB rules) is on you.

## 1. Structure

```txt
src/
  main.ts / instrument.ts / app.module.ts
  config/env.validation.ts      # zod env schema
  common/                       # decorators, guards, filters, interceptors, middlewares, exceptions, dto, types, utils
  infra/                        # external integrations: prisma, redis, queue, websocket (+ fcm, storage, store-payment later)
  modules/<domain>/             # one module = one API spec category
    dto/
      create-<target>.dto.ts
      <target>-response.dto.ts
    <domain>.controller.ts
    <domain>.service.ts
    <domain>.repository.ts
    <domain>.gateway.ts         # WebSocket only
    <domain>.module.ts
    <domain>.service.spec.ts
  generated/prisma/             # generated, never edit or commit
prisma/schema.prisma, prisma/migrations/
```

Domain modules (API spec category → module): 인증·회원 → `auth`, `users` / 보호소 입점 → `shelters` / 보호 동물·입양 → `animals`, `adoptions` / 후원·결제 → `sponsorships`, `settlements` / 채팅 → `chats` / 라이브 → `lives` / 이모티콘 → `emoticons` / 번역 → `translations` / 커뮤니티 → `posts` / 신고·관리자 → `reports`, `admin` / 공통 → `media`.

- Never use another module's repository. Import that module and call its **service** (export the service from its module).
- External services are wrapped in `infra/`; services depend on the wrapper, not on SDKs directly.
- ESM: relative imports end in `.js`.

## 2. Layer roles

| Layer      | Does                                                      | Does not                   |
| ---------- | --------------------------------------------------------- | -------------------------- |
| Controller | receive request, DTO validation, call service, return DTO | business logic             |
| Service    | business logic, transactions                              | touch `Request`/`Response` |
| Repository | Prisma queries only (`PrismaService` injected here only)  | business decisions         |
| Gateway    | receive/emit WebSocket events, call service               | business logic             |

## 3. Naming

| Target          | Rule                                           | Example                                        |
| --------------- | ---------------------------------------------- | ---------------------------------------------- |
| File            | kebab-case + role suffix                       | `shelters.service.ts`, `create-shelter.dto.ts` |
| Class           | PascalCase                                     | `SheltersService`                              |
| Method/variable | camelCase                                      | `applyShelter()`, `replyLimit`                 |
| Constant        | UPPER_SNAKE_CASE                               | `REPLY_BASE_COUNT`                             |
| Request DTO     | action + target + `Dto`                        | `CreateShelterApplicationDto`                  |
| Response DTO    | target + `ResponseDto`                         | `ShelterResponseDto`                           |
| Prisma model    | PascalCase singular, `@@map` plural snake_case | `model Shelter { @@map("shelters") }`          |
| Column          | camelCase field, `@map` snake_case             | `createdAt @map("created_at")`                 |
| Error code      | UPPER_SNAKE_CASE                               | `SHELTER_ALREADY_APPLIED`                      |
| WS event        | `domain.action`                                | `chat.message`, `live.started`                 |
| Queue           | `domain-job`                                   | `notification-push`, `live-vod`                |

## 4. API

- Base `/v1` (global prefix), JSON camelCase, cursor pagination: query `CursorPaginationQueryDto`, response `CursorPage<T>` (`items`, `nextCursor`, `hasNext`). Page with `WHERE id < :cursor ORDER BY id DESC LIMIT limit+1` — never OFFSET.
- URLs: plural nouns, kebab-case (`/shelter-applications`). Own resources under `/me` (`/users/me`, `/shelters/me/animals`). Operator APIs under `/admin/*`.
- Always map to a response DTO (static `from(entity)`); never return Prisma models.
- When an API is added or changed, update the Notion API spec in the same PR.

## 5. DTO and validation

- Global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })` is already set in `main.ts`; its first error message becomes `INVALID_INPUT`.
- Every body/query is a class-validator DTO. Business rules (reply length by sponsorship days, etc.) are checked in the service.

## 6. Errors

```ts
throw new AppException(ErrorCode.SHELTER_NOT_FOUND);
```

- Only `AppException` + `ErrorCode`. Add codes to `src/common/exceptions/error-code.ts` (status + Korean message together), grouped by domain.
- The global filter returns `{ code, message }`; unexpected errors → 500 + Sentry, no stack/SQL in responses.
- Map DB unique violations (Prisma `P2002`) to `CONFLICT`-type codes instead of checking first.

## 7. Auth

```ts
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(['SHELTER'])
@Post('me/animals')
createAnimal(@CurrentUser() user: AuthUser, @Body() dto: CreateAnimalDto) {}
```

- Roles: `DONOR` (any signed-in user), `SHELTER`, `ADMIN`. User comes only from `@CurrentUser()`; never trust a userId in the body.
- Scope by owner inside the query (`where: { id, shelterId }`), so other users' rows are simply not found (404).

## 8. Database (Prisma 7)

- IDs: `createId('<prefix>')` → `usr_01J...` (String `@id`, generated in the service). Prefixes: `usr`, `shl`, `ani`, `spn`, `msg`, ...
- Times: `DateTime @db.Timestamptz(3)` (UTC). Dates without time: `@db.Date`.
- Money: `Int` in KRW. No floats.
- Soft delete only where the ERD says (`users.deleted_at`).
- After editing `schema.prisma`: `npm run db:migrate -- --name <snake_case_name>` (needs `docker compose up -d`). A PR with a migration contains only that DB change (`db:` commits, `[db]` PR).
- Short transactions: `prisma.$transaction(async (tx) => ...)`; never await HTTP/queues inside one.

## 9. Payments and settlement

- Activating a sponsorship, paying a settlement, buying emoticons: always in a transaction.
- Store webhooks are idempotent by notification/transaction ID (unique column).
- Settlement payout API requires an `Idempotency-Key` header.

## 10. Async work (BullMQ), WebSocket

- Mass push, translation, VOD conversion go to a queue; the API answers immediately. Queue names live in `infra/queue/queue.constants.ts`. Default: 3 attempts, exponential backoff. Give jobs a deterministic `jobId` so they are not queued twice.
- Gateways use the Redis adapter already set in `main.ts` (path `/v1/ws`). Authenticate on connection; event names `domain.action`.

## 11. Logs, env vars, tests

- No `console.log` — `private readonly logger = new Logger(XService.name)`. Never log tokens, passwords, phone numbers, account numbers, receipts.
- New env var → `src/config/env.validation.ts` + `.env.example` (UPPER_SNAKE_CASE with service prefix, e.g. `FCM_PROJECT_ID`).
- Service unit tests are required for business rules (reply limits, settlement math, sponsorship state changes) — `*.spec.ts` beside the file, Vitest (`vi.fn()`). Payment and auth flows get e2e tests in `test/`.
