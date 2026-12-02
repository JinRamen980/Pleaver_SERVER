---
name: github-issue
description: Create GitHub issues from the issue templates (feat / fix / task) with the "[타입] 제목" title, assignee and label required. An issue must exist BEFORE any work (feature, API, bug fix, refactor, schema change, config change), so when a code-change request has no linked issue, ALWAYS create one with this skill first. Also use for "이슈 만들어줘", "이슈 등록", "버그 제보", "할 일 등록", and editing or closing issues.
---

# Create an issue

## Why an issue first

The issue is the unit and record of work. Branch names (`feature/12-...`), the PR's `closes #12` and review discussion all hang off the issue number — start without one and the trail breaks.

## Before creating

1. Look for an existing one: `gh issue list --state open --search "<keyword>"`. If found, reuse its number.
2. If the work is too big (PR over ~400 lines), split it into several issues.

## Templates (Korean output)

Follow `.github/ISSUE_TEMPLATE/`. Replace every placeholder (`> ~작성해 주세요.`) with real content.

**feat**

```markdown
## 📌 개요

> 무엇을 왜 하는지 한두 줄

## ✅ 작업 내용

- [ ] 커밋 단위와 비슷한 크기의 할 일
- [ ] ...

## 🔌 관련 API

> API-00 `POST /v1/...` (없으면 "없음")

## 🔗 참고

> 기능명세서 ID(FN-00), ERD, 노션 링크 등. 없으면 "없음"
```

**refactor / test / docs / chore / db** — same as feat without `## 🔌 관련 API`.

**fix** — sections: `## 📌 개요`, `## 🔁 재현 방법`, `## 🎯 기대 결과`, `## 💥 실제 결과`, `## 🖥 환경`, `## 📜 로그·에러(선택)`. Unknown fields stay as "확인 필요" (don't delete them).

## Create

Write the body to a temp file (scratchpad) and run the script. It adds the `[type]` title prefix, assignee `@me` and the type label, and checks the format.

```bash
bash .claude/skills/github-issue/scripts/create-issue.sh feat "보호소 입점 신청 API 구현" <body-file>
# extra labels after the body file: ... <body-file> db
```

- Titles say what is done: `[feat] 보호소 입점 신청 API 구현`, `[fix] 커서 페이지네이션 중복 조회`, `[db] Prisma 스키마 작성`.
- Tell the user the issue URL and number, and use the number in the branch name (`git-commit` skill).

## During work

- The checklist closes with the PR (`closes #n`). If scope changes, update it: `gh issue edit <n> --body-file <file>`.
- Issue comments say what changed — never a context-free one-liner.
