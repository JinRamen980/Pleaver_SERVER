import { ulid } from 'ulid';

/** 리소스 ID 생성: `{prefix}_{ULID}` (예: createId('usr') → usr_01J...) */
export const createId = (prefix: string): string => `${prefix}_${ulid()}`;
