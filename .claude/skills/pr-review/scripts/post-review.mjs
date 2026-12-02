#!/usr/bin/env node
// Post a code review: validate inline comment prefixes and the summary template, then submit as one review.
// Usage: node post-review.mjs <pr-number> <review.json>
// review.json: { "event": "COMMENT" | "REQUEST_CHANGES" | "APPROVE", "body": "summary", "comments": [{ "path", "line", "body", "start_line"? }] }
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [prNumber, reviewFile] = process.argv.slice(2);
if (!prNumber || !reviewFile) {
  console.error('Usage: node post-review.mjs <pr-number> <review.json>');
  process.exit(2);
}

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();
const fail = (msg) => {
  console.error(`✖ ${msg}`);
  process.exit(2);
};

const review = JSON.parse(readFileSync(reviewFile, 'utf8'));
const PREFIX = /^\[(필수|제안|질문|칭찬)\] /;
const SUMMARY_SECTIONS = [
  '## 📝 리뷰 요약',
  '## 🔧 필수 반영',
  '## 💡 제안',
  '## ❓ 질문',
  '## 👍 좋았던 점',
];

if (!['COMMENT', 'REQUEST_CHANGES', 'APPROVE'].includes(review.event))
  fail('event must be one of COMMENT / REQUEST_CHANGES / APPROVE');
for (const s of SUMMARY_SECTIONS)
  if (!review.body?.includes(s)) fail(`review summary template section missing: ${s}`);

const comments = review.comments ?? [];
comments.forEach((c, i) => {
  if (!c.path || !Number.isInteger(c.line)) fail(`comments[${i}] needs path and an integer line`);
  if (!PREFIX.test(c.body ?? ''))
    fail(`comments[${i}] body must start with a [필수]/[제안]/[질문]/[칭찬] prefix`);
});

const hasRequired = comments.some((c) => c.body.startsWith('[필수]'));
if (review.event === 'APPROVE' && hasRequired)
  fail('cannot APPROVE with [필수] comments (use REQUEST_CHANGES)');

const repo = gh('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner');
const me = gh('api', 'user', '--jq', '.login');
const author = gh('pr', 'view', prNumber, '--json', 'author', '--jq', '.author.login');

let event = review.event;
if (author === me && event !== 'COMMENT') {
  // GitHub blocks approve/request-changes on your own PR → post as a comment
  console.warn(`! Own PR: posting as COMMENT instead of ${event}`);
  event = 'COMMENT';
}

const payload = {
  event,
  body: review.body,
  comments: comments.map(({ path, line, start_line, body }) => ({
    path,
    line,
    side: 'RIGHT',
    ...(start_line ? { start_line, start_side: 'RIGHT' } : {}),
    body,
  })),
};

const dir = mkdtempSync(join(tmpdir(), 'review-'));
const payloadFile = join(dir, 'payload.json');
writeFileSync(payloadFile, JSON.stringify(payload));
const url = gh(
  'api',
  '--method',
  'POST',
  `repos/${repo}/pulls/${prNumber}/reviews`,
  '--input',
  payloadFile,
  '--jq',
  '.html_url',
);
console.log(url);
