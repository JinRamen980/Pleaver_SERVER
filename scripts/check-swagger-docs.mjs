// 빌드된 앱(dist)의 /docs-json에 Nest CLI swagger 플러그인이 만든 스키마가 들어 있는지 확인한다.
// Vitest e2e에는 플러그인이 적용되지 않으므로, 플러그인 회귀는 이 스모크 검사로만 잡힌다.
// 사용: node dist/main.js 실행 중에 node scripts/check-swagger-docs.mjs [baseUrl]
import assert from 'node:assert/strict';

const baseUrl = process.argv[2] ?? 'http://localhost:3000';
const TIMEOUT_MS = 30_000;

async function waitForHealth() {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) return;
    } catch {
      // 아직 부팅 중
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`${TIMEOUT_MS / 1000}초 안에 ${baseUrl}/health 가 응답하지 않았습니다.`);
}

await waitForHealth();

const res = await fetch(`${baseUrl}/docs-json`);
assert.equal(res.status, 200, '/docs-json 응답 실패');
const { components } = await res.json();
const schemas = components?.schemas ?? {};

// JSDoc · 유니언 타입에서 만든 스키마 (데코레이터 없음)
assert.deepEqual(
  schemas.HealthResponseDto?.properties?.status?.enum,
  ['ok'],
  'HealthResponseDto.status',
);
assert.deepEqual(
  schemas.ReadinessResponseDto?.properties?.database?.enum,
  ['up', 'down'],
  'ReadinessResponseDto.database',
);
assert.equal(
  schemas.ReadinessResponseDto?.properties?.ok?.type,
  'boolean',
  'ReadinessResponseDto.ok',
);

// 아직 커서 쿼리를 쓰는 API가 없어 문서 대신 빌드 결과의 플러그인 메타데이터로 확인한다.
const { CursorPaginationQueryDto } = await import('../dist/common/dto/cursor-pagination.dto.js');
const cursorMeta = CursorPaginationQueryDto._OPENAPI_METADATA_FACTORY?.();
assert.equal(cursorMeta?.cursor?.required, false, 'CursorPaginationQueryDto.cursor');

console.log('Swagger 플러그인 스키마 확인 완료');
