#!/usr/bin/env node
// List, reply to, and resolve review threads.
// GitHub-facing reply text stays Korean (team language).
// Usage:
//   node threads.mjs list <pr-number>                              unresolved threads (JSON)
//   node threads.mjs applied <pr-number> <threadId> <commit-hash> <summary-file>
//        → verify the commit is pushed to the PR branch → "✅ 반영했습니다" reply → resolve
//   node threads.mjs declined <pr-number> <threadId> <reason-file>
//        → "💬 반영하지 않았습니다" reply (not resolved — the reviewer decides)
//   node threads.mjs answer <pr-number> <threadId> <answer-file>
//        → reply to a [질문] (not resolved)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const [cmd, pr, ...rest] = process.argv.slice(2);
const run = (bin, args) => execFileSync(bin, args, { encoding: 'utf8' }).trim();
const gh = (...args) => run('gh', args);
const fail = (msg) => {
  console.error(`✖ ${msg}`);
  process.exit(2);
};
if (!cmd || !pr) fail('Usage: node threads.mjs <list|applied|declined|answer> <pr-number> ...');

const [owner, name] = gh('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner').split(
  '/',
);

function graphql(query, vars) {
  const args = ['api', 'graphql', '-f', `query=${query}`];
  for (const [k, v] of Object.entries(vars))
    args.push(typeof v === 'number' ? '-F' : '-f', `${k}=${v}`);
  return JSON.parse(gh(...args));
}

function fetchThreads() {
  const q = `query($owner:String!,$name:String!,$pr:Int!){repository(owner:$owner,name:$name){pullRequest(number:$pr){
    headRefName
    reviewThreads(first:100){nodes{id isResolved path line
      comments(first:50){nodes{databaseId author{login} body url}}}}}}}`;
  const data = graphql(q, { owner, name, pr: Number(pr) });
  return data.data.repository.pullRequest;
}

function findThread(threadId) {
  const { headRefName, reviewThreads } = fetchThreads();
  const thread = reviewThreads.nodes.find((t) => t.id === threadId);
  if (!thread) fail(`thread not found: ${threadId}`);
  return { headRefName, thread };
}

function reply(thread, body) {
  const firstCommentId = thread.comments.nodes[0].databaseId;
  return gh(
    'api',
    '--method',
    'POST',
    `repos/${owner}/${name}/pulls/${pr}/comments/${firstCommentId}/replies`,
    '-f',
    `body=${body}`,
    '--jq',
    '.html_url',
  );
}

function resolve(threadId) {
  graphql('mutation($id:ID!){resolveReviewThread(input:{threadId:$id}){thread{isResolved}}}', {
    id: threadId,
  });
}

const readText = (file) => {
  const text = readFileSync(file, 'utf8').trim();
  if (!text) fail(`file is empty: ${file}`);
  return text;
};

switch (cmd) {
  case 'list': {
    const { reviewThreads } = fetchThreads();
    const open = reviewThreads.nodes
      .filter((t) => !t.isResolved)
      .map((t) => ({
        threadId: t.id,
        path: t.path,
        line: t.line,
        comments: t.comments.nodes.map((c) => ({
          author: c.author?.login,
          body: c.body,
          url: c.url,
        })),
      }));
    console.log(JSON.stringify(open, null, 2));
    break;
  }
  case 'applied': {
    const [threadId, sha, summaryFile] = rest;
    if (!threadId || !sha || !summaryFile)
      fail('applied <pr-number> <threadId> <commit-hash> <summary-file>');
    const { headRefName, thread } = findThread(threadId);
    run('git', ['fetch', '-q', 'origin', headRefName]);
    let fullSha;
    try {
      fullSha = run('git', ['rev-parse', '--verify', `${sha}^{commit}`]);
      run('git', ['merge-base', '--is-ancestor', fullSha, `origin/${headRefName}`]);
    } catch {
      fail(`commit ${sha} is not on origin/${headRefName}; push it first`);
    }
    const short = fullSha.slice(0, 7);
    const body = `✅ 반영했습니다. → ${short}\n\n${readText(summaryFile)}`;
    console.log(reply(thread, body));
    resolve(threadId);
    console.log(`resolved: ${threadId}`);
    break;
  }
  case 'declined': {
    const [threadId, reasonFile] = rest;
    if (!threadId || !reasonFile) fail('declined <pr-number> <threadId> <reason-file>');
    const { thread } = findThread(threadId);
    console.log(reply(thread, `💬 반영하지 않았습니다.\n\n**이유**: ${readText(reasonFile)}`));
    break;
  }
  case 'answer': {
    const [threadId, answerFile] = rest;
    if (!threadId || !answerFile) fail('answer <pr-number> <threadId> <answer-file>');
    const { thread } = findThread(threadId);
    console.log(reply(thread, `💡 답변드립니다.\n\n${readText(answerFile)}`));
    break;
  }
  default:
    fail(`unknown command: ${cmd}`);
}
