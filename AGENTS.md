# AGENTS.md

보글보글(유기동물 보호소 후원 플랫폼) API 서버. 폴더 구조·컨벤션 요약은 `README.md`를 먼저 읽을 것.

## NestJS

This app's version of NestJS (12) is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter. Official NestJS and Prisma agent skills are installed under `.claude/skills` and `.agents/skills`.

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

## Project rules

- Prisma 7 with the `prisma-client` generator: import from `src/generated/prisma/client.js`. Inject `PrismaService` only in repositories. Run `npm run db:generate` after editing `prisma/schema.prisma`.
- Throw only `AppException(ErrorCode.X)`; add new codes to `src/common/exceptions/error-code.ts`. Error body is `{ code, message }`.
- Auth: `@UseGuards(JwtAuthGuard, RolesGuard)`, `@Roles([...])`, `@CurrentUser()`. Never trust a userId from the request body.
- Validate every body/query with a class-validator DTO. Return response DTOs, never Prisma entities.
- New env vars go in both `src/config/env.validation.ts` and `.env.example`.
- No `console.log`; use `Logger`. Never log tokens, passwords, phone or account numbers.
- Unit tests sit beside the code as `*.spec.ts`; e2e tests in `test/`.

Before declaring a task done: `npm run lint`, `npm run typecheck`, `npm test`.
