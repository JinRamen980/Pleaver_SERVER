@AGENTS.md

## Language

- Reply to the user in **Korean**.
- Everything posted to GitHub or git is written in **Korean**: issues, PR titles/bodies, review comments, review replies, PR comments, commit messages.
- Harness files under `.claude/` (skills, agents, scripts) are written in English. Korean templates inside them are output formats — keep them in Korean.

## Harness: Bogeulbogeul server development workflow

**Goal:** Run issue → branch → convention-compliant implementation in small commits → PR (template, assignee, reviewer, labels) → code review → review response (reply with commit hash, resolve) consistently by the team's rules.

**Trigger:** Use the `pleaver-workflow` skill for any request that changes code in this repo (API, feature, Prisma schema, bug fix, refactor, config change), creates issues/PRs, reviews code, or responds to reviews. An issue must exist before any work starts. Simple questions can be answered directly.

**Change log:**

| Date       | Change        | Target | Reason |
| ---------- | ------------- | ------ | ------ |
| 2026-12-02 | Initial setup | All    | -      |
