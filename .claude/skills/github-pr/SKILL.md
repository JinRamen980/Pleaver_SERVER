---
name: github-pr
description: Open a PR to develop that follows the PR template, with the "[타입] 제목" title (e.g. [feat] 로그인 기능 구현) and assignee, reviewer, labels and linked issue all set. ALWAYS use this skill for "PR 올려줘", "PR 만들어줘", "풀리퀘", "머지 요청", or asking for review after finishing work. Also for editing a PR's title/body/labels and Draft PRs.
---

# Open a PR

## Before creating

1. A linked issue number exists. If not, create one with `github-issue` first.
2. Commits follow `git-commit` (small units, `타입: 내용`): `git log --oneline origin/develop..HEAD`. Discuss oversized commits with the user before the PR.
3. Checks pass (CI runs the same):
   ```bash
   npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build
   ```
4. Over ~400 changed lines (`git diff --stat origin/develop...HEAD`) → suggest splitting. A migration PR contains only the DB change.

## Title

`[타입] 무엇을 했는지` — same types as commits (`feat` `fix` `refactor` `test` `docs` `chore` `db`, urgent fixes `hotfix`).

- `[feat] 보호소 입점 신청 기능 구현`
- `[fix] 커서 페이지네이션 중복 조회 수정`
- `[db] Prisma 스키마 작성`

## Body template (Korean)

Follow `.github/pull_request_template.md` exactly and replace every placeholder (`> ~작성해 주세요.`).

```markdown
## ❓ 개요

> 이 PR이 왜 필요한지 한두 줄

## #️⃣ 연관된 이슈

> closes #12

## 📝 작업 내용

- 커밋 흐름에 맞춰 무엇을 했는지

## 🔌 변경된 API

| Method | Endpoint | 변경 내용 |
| ------ | -------- | --------- |
| POST   | /v1/...  | 추가      |

(없으면 표 대신 "없음")

## 🗄 DB 변경

- [x] 없음 / - [x] 있음 (마이그레이션 파일: prisma/migrations/...)

## 🧪 테스트 방법

1. 리뷰어가 재현할 수 있는 순서 (요청 예시, 실행한 테스트)

## ✅ 체크리스트

- [x] API명세서 반영 (해당 없으면 체크 후 "해당 없음")
- [x] 테스트 추가·통과
- [x] 새 환경 변수는 `.env.example`에 추가
- [x] 민감 정보 로그 없음

## 📄 리뷰 요청사항

> 특히 봐줬으면 하는 부분, 고민한 선택지. 없으면 "없음"
```

`closes #n` is required by `pr-rules.yml`. GitHub only auto-closes on merges into the default branch (main), so `close-linked-issues.yml` closes them on `develop` merges — the issue not showing under "Development" is expected.

## Create

Write the body to a temp file and run the script. It:

- checks template sections, issue link, leftover placeholders, uncommitted changes and commit message format
- picks the base (`hotfix/*` → `main`, otherwise `develop`)
- pushes the branch, sets assignee `@me`, reviewers (all collaborators except you) and the type label

```bash
bash .claude/skills/github-pr/scripts/create-pr.sh feat "보호소 입점 신청 기능 구현" <body-file>
# extra labels: ... <body-file> db
# explicit reviewers: REVIEWERS=ma94275 bash .claude/skills/github-pr/scripts/create-pr.sh ...
```

If rejected, fix what the message says and re-run. For early sharing, switch to Draft after creation: `gh pr ready --undo <n>`.

## After creating

- Give the user the PR URL.
- `gh pr checks <n> --watch`; on failure read `gh run view --log-failed`, fix and commit.
- Never merge — a human merges (1+ approval + CI green, Squash merge, delete branch).
