---
name: pr-review
description: Review a PR and post it to GitHub in the team template — inline comments start with [필수]/[제안]/[질문]/[칭찬], the review summary has fixed sections. ALWAYS use this skill for "PR 리뷰해줘", "코드리뷰", "#12 봐줘", "리뷰 코멘트 달아줘", leaving a general PR comment, re-reviews and checking that feedback was applied. Responding to reviews you received is the review-response skill.
---

# Code review

## What to look for (priority order)

1. **Bugs** — wrong logic, missing error handling, race conditions (check-then-write without a unique index or transaction), unawaited promises, unclosed resources.
2. **Security / data** — missing `JwtAuthGuard`/`@Roles`, trusting a userId from the body, queries not scoped by owner (another user's row is readable), secrets or tokens in logs, stack/SQL leaking into responses, non-idempotent store webhooks or payouts, money as float.
3. **Conventions** — per the `code-convention` skill: layer roles, cross-module repository use, `AppException`/`ErrorCode` only, response DTOs instead of Prisma models, naming, snake_case mapping, `Timestamptz`, cursor pagination, queue/event names, new env vars in `env.validation.ts` + `.env.example`.
4. **Contract consistency** — response shape matches the API spec, DTO fields vs Prisma model, migration matches the schema change, error codes match the spec's table.
5. **Tests** — business rules (limits, settlement math, state transitions) without service tests.
6. **Readability** — services doing too much, names that don't explain intent.

Don't comment on what ESLint/Prettier catch — CI handles it.

## Procedure

1. Read the PR and diff:
   ```bash
   gh pr view <n> --json title,body,author,headRefName,files,commits
   gh pr diff <n>
   ```
2. Check the linked issue (`closes #n`) against the change.
3. If the diff lacks context, read the branch: `gh pr checkout <n>`, read files, then switch back to the original branch.
4. Collect comments in a temp `review.json` and post them at once with the script.

## Inline comment template (Korean)

Start with a prefix so the author can decide at a glance.

| Prefix   | Meaning                     |
| -------- | --------------------------- |
| `[필수]` | must fix before merge       |
| `[제안]` | better option, optional     |
| `[질문]` | asking because it's unclear |
| `[칭찬]` | something done well         |

````markdown
[필수] 한 줄 요약

**이유**: 왜 문제인지 / 어떤 상황에서 깨지는지

**제안**:

```suggestion
해당 줄을 대체할 코드 (코드 제안이 없으면 이 블록 생략)
```
````

- One issue per comment. Same problem in several places → comment on the first and list "같은 패턴: a.ts:10, b.ts:22".
- `line` is the line number in the **new file** and must be inside the diff. Multi-line: also `start_line`.
- `[필수]` only when you can explain a concrete failure. Speculation goes in `[질문]`.

## Review summary template (Korean, review body)

```markdown
## 📝 리뷰 요약

> 전체 평가 한두 줄

## 🔧 필수 반영

- (없으면 "없음") 파일:줄 — 요약

## 💡 제안

- (없으면 "없음")

## ❓ 질문

- (없으면 "없음")

## 👍 좋았던 점

- 구체적으로 한 가지 이상
```

## Post

```json
{
  "event": "REQUEST_CHANGES",
  "body": "## 📝 리뷰 요약\n...",
  "comments": [
    { "path": "src/modules/shelters/shelters.service.ts", "line": 42, "body": "[필수] ..." }
  ]
}
```

```bash
node .claude/skills/pr-review/scripts/post-review.mjs <PR-number> <review.json>
```

- event: `REQUEST_CHANGES` if any `[필수]`, else `APPROVE` or `COMMENT`. Approve/request-changes are official decisions under the user's account — if the user only asked to "take a look", use `COMMENT`.
- On your own PR GitHub blocks approve/request-changes, so the script posts `COMMENT` instead.
- The script validates prefixes and summary sections and prints the review URL.

## General PR comments (not a review)

Use the same prefixes:

```bash
gh pr comment <n> --body "[질문] 이 API는 탈퇴한 사용자 요청도 받나요?"
```

## Re-review

When fix commits arrive, open the hash from each reply (`git show <hash>`) and confirm it really applied. If nothing `[필수]` remains, approve. If you disagree with a "not applied" reason, continue in that thread.
