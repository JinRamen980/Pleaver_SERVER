---
name: review-response
description: Handle review comments you received — for applied ones, fix, commit and push, then reply with the commit hash and resolve the thread; for declined ones, reply with the reason and leave the thread open. ALWAYS use this skill for "리뷰 반영해줘", "코멘트 반영", "리뷰 답글 달아줘", "피드백 처리", "#12 리뷰 확인해줘", "리뷰 남은 거 처리". Writing a review is the pr-review skill.
---

# Review response

## Principles

- **Applied → reply with the commit hash and resolve**, so the reviewer only has to open that commit.
- **Not applied → reply with the reason and do NOT resolve** — the reviewer decides. Never skip silently or resolve alone.
- One comment = one commit by default. If one fix solves several comments, use one commit and put the same hash in each thread.

## Procedure

1. Collect unresolved threads:
   ```bash
   gh pr checkout <PR-number>
   node .claude/skills/review-response/scripts/threads.mjs list <PR-number>
   ```
   Also check general PR comments (not threads): `gh pr view <n> --comments`.
2. Classify each thread. The prefix is the default, the content wins.
   | Prefix   | Default                                                                         |
   | -------- | ------------------------------------------------------------------------------- |
   | `[필수]` | apply. If it can't be applied, confirm with the user first, then reply with why |
   | `[제안]` | apply if sound; otherwise decline with a reason                                 |
   | `[질문]` | answer; if the question reveals a defect, also fix it                           |
   | `[칭찬]` | no reply needed                                                                 |
3. If a classification is unclear or changes the design direction, show the classification to the user and confirm before proceeding.
4. Fix one item at a time and commit per the `git-commit` skill. The message describes the fix (`fix: 보호소 조회 쿼리 소유자 조건 추가`) — never "리뷰 반영".
5. Check, then push: `npm run lint && npm run typecheck && npm test && git push`
6. Reply per thread (templates below). Write the text to a temp file and pass it to the script.
7. Report a table to the user (thread → applied/declined/answered + hash) and re-request review: `gh pr edit <n> --add-reviewer <reviewer>`.

## Reply templates (Korean) and commands

**Applied** — the script verifies the commit is pushed to the PR branch, replies, then resolves.

```markdown
✅ 반영했습니다. → a1b2c3d ← added by the script

- 무엇을 어떻게 바꿨는지 한두 줄 ← summary file content
```

```bash
node .claude/skills/review-response/scripts/threads.mjs applied <PR-number> <threadId> <commit-hash> <summary-file>
```

**Declined** — not resolved.

```markdown
💬 반영하지 않았습니다.

**이유**: 구체적인 근거 (컨벤션·API명세서, 트레이드오프, 범위 밖이면 후속 이슈 번호)
```

```bash
node .claude/skills/review-response/scripts/threads.mjs declined <PR-number> <threadId> <reason-file>
```

If it's out of scope for later, create an issue with `github-issue` and put `#n` in the reason.

**Answer to a question** — not resolved (the asker closes it).

```bash
node .claude/skills/review-response/scripts/threads.mjs answer <PR-number> <threadId> <answer-file>
```

**Replying to a general PR comment** — quote it, same format:

```bash
gh pr comment <n> --body "> 원래 코멘트 요약

✅ 반영했습니다. → a1b2c3d
- 변경 내용"
```
