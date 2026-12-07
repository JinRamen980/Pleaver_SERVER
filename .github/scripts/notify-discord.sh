#!/usr/bin/env bash
# CI 결과를 Discord 임베드로 보낸다. (.github/workflows/ci.yml의 notify job에서 실행)
# 필요한 env: WEBHOOK_URL, GH_TOKEN, REPO, RUN_ID, RUN_ATTEMPT, RUN_NUMBER, RUN_URL, SERVER_URL,
#            EVENT_NAME, ACTOR, SHA, REF_NAME, HEAD_REF, BASE_REF, PR_NUMBER, PR_TITLE, PR_URL, COMMIT_MSG
set -euo pipefail

if [ -z "${WEBHOOK_URL:-}" ]; then
  echo "DISCORD_CI_WEBHOOK_URL이 없어 알림을 건너뜁니다."
  exit 0
fi

# 이번 실행의 job · step 결과 (notify job 자신은 제외)
JOBS="$(gh api "repos/$REPO/actions/runs/$RUN_ID/attempts/$RUN_ATTEMPT/jobs" \
  --jq '{jobs: [.jobs[] | select(.name != "notify")]}')"

ALL_OK="$(jq -r 'all(.jobs[]; .conclusion == "success")' <<<"$JOBS")"

# 잡별 단계 체크리스트
STEPS="$(jq -r '
  def icon:
    if . == "success" then "✅"
    elif . == "failure" then "❌"
    elif . == "skipped" then "⏭️"
    elif . == "cancelled" then "⏹️"
    else "⏳" end;
  def dur:
    if .started_at == null or .completed_at == null then ""
    else ((.completed_at | fromdateiso8601) - (.started_at | fromdateiso8601)) as $s
      | if $s >= 60 then " · \($s / 60 | floor)m \($s % 60)s" else " · \($s)s" end
    end;
  [ .jobs[]
    | "\(.conclusion | icon) **\(.name)**\(dur)\n"
      + ( [ .steps[]
            | select(.name | test("^(Set up job|Complete job|Post |Run actions/)") | not)
            | "　\(.conclusion | icon) \(.name)" ]
          | join("\n") )
  ] | join("\n\n")
' <<<"$JOBS")"

FAILED="$(jq -r '[.jobs[].steps[] | select(.conclusion == "failure") | .name] | join(", ")' <<<"$JOBS")"

SHORT_SHA="${SHA:0:7}"
COMMIT_URL="$SERVER_URL/$REPO/commit/$SHA"

if [ "$EVENT_NAME" = "pull_request" ]; then
  HEADLINE="[#$PR_NUMBER ${PR_TITLE//[\[\]]/}]($PR_URL)"
  BRANCH_LINE="🌿 \`$HEAD_REF\` → \`$BASE_REF\`"
  KIND="Pull Request"
else
  FIRST_LINE="$(printf '%s' "$COMMIT_MSG" | head -n 1 | cut -c1-120)"
  HEADLINE="[${FIRST_LINE//[\[\]]/}]($COMMIT_URL)"
  BRANCH_LINE="🌿 \`$REF_NAME\`"
  KIND="Push"
fi

if [ "$ALL_OK" = "true" ]; then
  TITLE="✅ CI 통과"
  COLOR=5763719   # #57F287 (Discord green)
else
  TITLE="❌ CI 실패"
  COLOR=15548997  # #ED4245 (Discord red)
fi

DESCRIPTION="### $HEADLINE
$BRANCH_LINE · [\`$SHORT_SHA\`]($COMMIT_URL)

$STEPS"

if [ -n "$FAILED" ]; then
  DESCRIPTION="$DESCRIPTION

> 🔍 **실패한 단계:** $FAILED"
fi

jq -n \
  --arg title "$TITLE" \
  --arg url "$RUN_URL" \
  --arg desc "$DESCRIPTION" \
  --argjson color "$COLOR" \
  --arg actor "$ACTOR" \
  --arg actorUrl "$SERVER_URL/$ACTOR" \
  --arg actorIcon "$SERVER_URL/$ACTOR.png?size=64" \
  --arg footer "Pleaver CI · $KIND · Run #$RUN_NUMBER" \
  --arg time "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  '{
    username: "Pleaver CI",
    avatar_url: "https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png",
    embeds: [{
      author: {name: $actor, url: $actorUrl, icon_url: $actorIcon},
      title: $title,
      url: $url,
      description: $desc,
      color: $color,
      footer: {text: $footer},
      timestamp: $time
    }]
  }' >/tmp/discord-payload.json

# 실패 시 Discord가 돌려준 에러 본문을 남긴다 (curl -f는 본문을 버린다)
STATUS="$(curl -sS -o /tmp/discord-response.txt -w '%{http_code}' \
  -X POST -H "Content-Type: application/json" \
  --data @/tmp/discord-payload.json "$WEBHOOK_URL")"

if [ "${STATUS:0:1}" != "2" ]; then
  echo "::error::Discord 웹훅 전송 실패 (HTTP $STATUS): $(cat /tmp/discord-response.txt)"
  exit 1
fi
