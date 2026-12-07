---
name: git-commit
description: Commit rules for this repo — split changes into small logical units and commit as "타입: 무엇을 했는지" (e.g. feat: 보호소 조회 API 추가), and create branches by convention. ALWAYS use this skill for any git commit or branch work — "커밋해줘", "커밋 나눠줘", "브랜치 만들어줘", saving work, push — including review-response commits and rewriting commit messages.
---

# Commit rules

## Why small commits

Reviewers follow intent commit by commit, review replies can point to the exact commit hash that applied a comment, and a bad change can be reverted alone. So **one commit = one change**.

## Message format (Korean)

```txt
타입: 무엇을 했는지 (한국어, 20자 안팎)

(선택) 왜 했는지, 참고 사항
```

| Type       | Meaning                          |
| ---------- | -------------------------------- |
| `feat`     | new feature / API                |
| `fix`      | bug fix                          |
| `refactor` | code improvement, same behaviour |
| `test`     | add/change tests                 |
| `docs`     | docs (README, API spec notes)    |
| `chore`    | config, packages, build, CI      |
| `db`       | Prisma schema / migration        |

`.husky/commit-msg` checks the first line and the PR CI checks every commit again. If rejected, fix the message and commit again — never bypass with `--no-verify`.

Good: `feat: 보호소 입점 신청 API 추가`, `feat: 입점 신청 DTO 추가`, `db: 회원·보호소 스키마 추가`, `test: 답장 한도 계산 테스트 추가`, `fix: 커서 페이지네이션 중복 조회 수정`
Bad: `feat: 보호소 기능` (too big — split DTO / repository / service / controller), `수정`, `fix: 여러가지 수정`, `fix: 리뷰 반영`

## How to split

Build bottom-up so typecheck passes at every commit:

1. `chore:` package install / config (`chore: @nestjs/throttler 설치`)
2. `db:` schema change + migration (separate PR when possible)
3. `feat:` error codes, common pieces (`feat: 보호소 에러 코드 추가`)
4. `feat:` DTOs (`feat: 보호소 입점 신청 DTO 추가`)
5. `feat:` repository (`feat: 보호소 repository 추가`)
6. `feat:` service logic (`feat: 보호소 입점 신청 로직 추가`)
7. `test:` service tests (`test: 입점 신청 중복 검사 테스트 추가`)
8. `feat:` controller / gateway + module wiring (`feat: 보호소 입점 신청 API 추가`)

If the one-line message can't describe the whole commit ("~하고 ~함"), split it.

## Procedure

1. `git status`, `git diff` to see everything.
2. Stage per logical unit with explicit paths: `git add <files...>`. Do not use `git add -A` / `git add .` (breaks units). Interactive `git add -p` doesn't work here — instead commit each change as soon as it is done.
3. Commit, then check `git log --oneline`.
4. lint-staged runs ESLint and Prettier before each commit. If it fails, fix and commit again.
5. Commits made by Claude end the body with the session's `Co-Authored-By:` line.

## Branches

Branch from `develop` with the issue number (or spec ID).

| Branch                | Use                                   | Example                                                 |
| --------------------- | ------------------------------------- | ------------------------------------------------------- |
| `feature/{ID}-{desc}` | feature                               | `feature/12-shelter-apply`, `feature/API-30-reply-send` |
| `fix/{ID}-{desc}`     | bug                                   | `fix/23-cursor-duplicate`                               |
| `refactor/{desc}`     | refactor                              | `refactor/error-filter`                                 |
| `chore/{desc}`        | config / deps                         | `chore/harness-setup`                                   |
| `db/{ID}-{desc}`      | schema / migration                    | `db/5-prisma-schema`                                    |
| `hotfix/{desc}`       | urgent fix after deploy (from `main`) | `hotfix/login-500`                                      |

```bash
git checkout develop && git pull origin develop
git checkout -b feature/12-shelter-apply
```

`{desc}` is English kebab-case. An issue must exist before work starts — create it first with the `github-issue` skill.
