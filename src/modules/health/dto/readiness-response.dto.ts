export type DependencyStatus = 'up' | 'down';

/** 요청 처리 가능 여부 (DB · Redis 연결 상태) */
export class ReadinessResponseDto {
  /** DB · Redis가 모두 `up`이면 true */
  ok: boolean;

  /** PostgreSQL 연결 상태 */
  database: DependencyStatus;

  /** Redis 연결 상태 */
  redis: DependencyStatus;
}
