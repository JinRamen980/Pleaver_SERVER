---
name: pleaver-workflow
description: Orchestrator for all development work on the Bogeulbogeul (Pleaver) NestJS server — issue → branch from develop → implement by convention in small commits → checks → PR (template, assignee, reviewer, labels) → code review → review response (reply with commit hash, resolve). ALWAYS start here when asked to change code in this repo: implement an API or feature, change the Prisma schema, fix a bug, refactor, change config. Also covers follow-ups such as "continue", "run again", "apply the review", "open the PR", "finish the rest", "revise the previous work" (Korean: "구현해줘", "만들어줘", "고쳐줘", "이어서", "리뷰 반영", "PR 올려줘"). Answer simple questions unrelated to code changes directly.
---

# Bogeulbogeul server development workflow

## Language

- Talk to the user in **Korean**.
- Everything that goes to GitHub or git is **Korean**: issue and PR titles/bodies, review comments, replies, PR comments, commit messages. The Korean templates in the skills below are the required output formats.
- Sub-agent prompts may be in English, but restate this language rule in every agent prompt.

## Execution mode

**Sub-agent pipeline (generate → verify).** Different agents implement and review so the review stays independent. State is shared through GitHub (issues, PRs, review threads) and the git branch — no intermediate files.

| Agent                       | Definition                        | Phases                         |
| --------------------------- | --------------------------------- | ------------------------------ |
| be-developer                | `.claude/agents/be-developer.md`  | 3 implement, 7 review response |
| code-reviewer               | `.claude/agents/code-reviewer.md` | 6 code review                  |
| Orchestrator (main session) | this skill                        | 0–2, 4–5, user confirmations   |

Call agents with the `Agent` tool (`subagent_type: "general-purpose"`, `model: "opus"`), starting the prompt with "Read `.claude/agents/<name>.md` and work in that role." For small changes (1–2 files, 1–3 commits) the main session may do the work itself, following the same skills.

## Phase 0: Context check

```bash
git status --short && git branch --show-current
gh pr status
```

| Situation                                            | Start at                 |
| ---------------------------------------------------- | ------------------------ |
| New work request                                     | Phase 1                  |
| Work branch has commits, no PR ("continue")          | Phase 3 (re-invoke) or 4 |
| PR exists, "review it"                               | Phase 6                  |
| PR has unresolved review threads, "apply the review" | Phase 7                  |
| Partial change to previous result                    | Re-run only that phase   |

If the working tree has uncommitted changes you didn't make, ask the user what they are before doing anything.

## Phase 1: Issue (required before any work)

`github-issue` skill. Reuse a related open issue if one exists; otherwise create one from the template. Never change code without an issue.

## Phase 2: Branch

Per `git-commit`:

```bash
git checkout develop && git pull origin develop
git checkout -b feature/<issue-number>-<english-description>
```

## Phase 3: Implement (be-developer)

Input: issue number and body, branch, related spec (API spec ID, ERD, Notion). Output: small commits and a report. If the report lists implementation options, ask the user and re-invoke. Pass follow-up issue suggestions to the user in Phase 5.

## Phase 4: Checks

Verify directly — don't trust the agent's report alone:

```bash
npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build
git log --oneline origin/develop..HEAD
```

If a commit mixes several concerns or has a bad message, re-invoke be-developer to clean it up.

## Phase 5: PR

`github-pr` skill. Pushing and opening a PR is visible to teammates, so show the user the commit list and PR title first (proceed directly if they already said "PR까지 올려줘"). After creation, `gh pr checks <n> --watch`.

## Phase 6: Code review (code-reviewer, on request)

When the user wants a review or asks to review a teammate's PR. Input: PR number. Report the returned `[필수]` list.

## Phase 7: Review response (be-developer, response mode)

1. Collect unresolved threads with `threads.mjs list` and draft a classification: apply / decline / answer.
2. If a `[필수]` would be declined or the design direction changes, confirm with the user.
3. Pass the PR number and confirmed classification to be-developer: commit → push → reply with hash + resolve (applied) / reply with reason (declined).
4. Report the result table and re-request review.

## Error handling

| Situation                 | Response                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| Agent fails               | Re-invoke once; if it fails again, stop that phase and report the cause                    |
| Checks fail               | Re-invoke be-developer to fix; after 2 failures, report to the user                        |
| Script rejects for format | Fix per the message and re-run (never `--no-verify` or bypass checks)                      |
| CI fails                  | Read `gh run view --log-failed` and commit a fix                                           |
| Docker/DB not running     | Ask the user to start Docker Desktop, or generate migration SQL with `prisma migrate diff` |
| gh auth error             | Ask the user to run `! gh auth login`                                                      |

Never merge — a human merges (Squash merge) after approval.

## Test scenarios

**Happy path** — "보호소 입점 신청 API 구현해줘"

1. Phase 0: on develop, clean → new work
2. Phase 1: issue #N `[feat] 보호소 입점 신청 API 구현` (label feat, assignee self)
3. Phase 2: `feature/N-shelter-apply`
4. Phase 3: commits `feat: 보호소 에러 코드 추가` → `feat: 입점 신청 DTO 추가` → `feat: 보호소 repository 추가` → `feat: 입점 신청 로직 추가` → `test: 중복 신청 검사 테스트 추가` → `feat: 입점 신청 API 추가`
5. Phase 4 passes / Phase 5: PR `[feat] 보호소 입점 신청 API 구현`, closes #N, reviewer and label set by the script

**Error path** — a `[필수]` comment conflicts with the API spec

1. In Phase 7 classification, mark it "decline candidate" and confirm with the user
2. User agrees → `declined` reply with the reason (spec link), not resolved
3. Apply the rest → hash replies + resolve → report the table
