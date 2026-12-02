#!/usr/bin/env bash
# 이슈 생성: 제목 형식·담당자·라벨을 강제한다.
# 사용법: create-issue.sh <type> "<제목>" <본문파일> [추가라벨...]
#   예: create-issue.sh feat "보호소 입점 신청 API 구현" /tmp/issue.md
set -euo pipefail

TYPES="feat fix refactor test docs chore db"
type="${1:-}"; title="${2:-}"; body_file="${3:-}"
shift 3 2>/dev/null || { echo "사용법: $0 <type> \"<제목>\" <본문파일> [추가라벨...]" >&2; exit 2; }

[[ " $TYPES " == *" $type "* ]] || { echo "✖ 타입은 다음 중 하나: $TYPES" >&2; exit 2; }
[[ -n "$title" ]] || { echo "✖ 제목이 비어 있습니다" >&2; exit 2; }
[[ -s "$body_file" ]] || { echo "✖ 본문 파일이 없거나 비어 있습니다: $body_file" >&2; exit 2; }
grep -q '## 📌 개요' "$body_file" || { echo "✖ 본문이 이슈 템플릿 형식이 아닙니다 ('## 📌 개요' 섹션 없음)" >&2; exit 2; }
if grep -qF '작성해 주세요' "$body_file"; then
  echo "✖ 템플릿 안내 문구가 그대로 남아 있습니다. 실제 내용으로 바꿔주세요" >&2; exit 2
fi

# 제목에 이미 [타입]이 붙어 있으면 떼고 다시 붙인다
title="$(echo "$title" | sed -E 's/^\[[a-z]+\] *//')"

args=(--title "[$type] $title" --body-file "$body_file" --assignee @me --label "$type")
for extra in "$@"; do args+=(--label "$extra"); done

gh issue create "${args[@]}"
