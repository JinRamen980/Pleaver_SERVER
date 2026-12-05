import type {
  ShelterAdminStatus,
  ShelterApplicationStatus,
  ShelterDocumentType,
  ShelterOperationType,
} from '../../generated/prisma/client.js';

export const SHELTER_OPERATION_TYPES = [
  'PUBLIC_CENTER',
  'PRIVATE',
] as const satisfies readonly ShelterOperationType[];

export const SHELTER_APPLICATION_STATUSES = [
  'PENDING',
  'REVIEWING',
  'SITE_CHECK',
  'NEEDS_REVISION',
  'APPROVED',
  'REJECTED',
] as const satisfies readonly ShelterApplicationStatus[];

export const SHELTER_DOCUMENT_TYPES = [
  'DESIGNATION_CERTIFICATE',
  'BUSINESS_REGISTRATION',
  'NONPROFIT_NUMBER_CERTIFICATE',
  'BANKBOOK',
  'ETC',
] as const satisfies readonly ShelterDocumentType[];

/** 기관 증빙 서류 (이 중 하나는 반드시 있어야 한다) */
export const INSTITUTION_DOCUMENT_TYPES: readonly ShelterDocumentType[] = [
  'DESIGNATION_CERTIFICATE',
  'BUSINESS_REGISTRATION',
  'NONPROFIT_NUMBER_CERTIFICATE',
];

export const SHELTER_ADMIN_STATUSES = [
  'NORMAL',
  'WARNED',
  'SUSPENDED',
] as const satisfies readonly ShelterAdminStatus[];

/** 진행 중인 신청 (사용자당 1건) */
export const IN_PROGRESS_APPLICATION_STATUSES: readonly ShelterApplicationStatus[] = [
  'PENDING',
  'REVIEWING',
  'SITE_CHECK',
  'NEEDS_REVISION',
];

/** 운영자 심사 처리 */
export const SHELTER_APPLICATION_DECISIONS = [
  'START_REVIEW',
  'SITE_CHECK',
  'REQUEST_REVISION',
  'APPROVE',
  'REJECT',
] as const;
export type ShelterApplicationDecision = (typeof SHELTER_APPLICATION_DECISIONS)[number];

/** 처리별 결과 상태와 처리할 수 있는 현재 상태 */
export const DECISION_TRANSITIONS: Record<
  ShelterApplicationDecision,
  { to: ShelterApplicationStatus; from: readonly ShelterApplicationStatus[] }
> = {
  START_REVIEW: { to: 'REVIEWING', from: ['PENDING'] },
  SITE_CHECK: { to: 'SITE_CHECK', from: ['PENDING', 'REVIEWING'] },
  REQUEST_REVISION: { to: 'NEEDS_REVISION', from: ['PENDING', 'REVIEWING', 'SITE_CHECK'] },
  APPROVE: { to: 'APPROVED', from: ['PENDING', 'REVIEWING', 'SITE_CHECK'] },
  REJECT: { to: 'REJECTED', from: ['PENDING', 'REVIEWING', 'SITE_CHECK', 'NEEDS_REVISION'] },
};

export const SHELTER_NAME_MAX_LENGTH = 50;
export const REPRESENTATIVE_MAX_LENGTH = 30;
export const ADDRESS_MAX_LENGTH = 200;
export const CONTACT_MAX_LENGTH = 30;
export const INTRO_MAX_LENGTH = 1000;
export const MAX_APPLICATION_DOCUMENTS = 10;
export const REVIEW_REASON_MAX_LENGTH = 1000;
export const MAX_REVISION_ITEMS = 20;
export const MEMO_MAX_LENGTH = 2000;
export const WELCOME_MESSAGE_MAX_LENGTH = 500;
export const CONSULTATION_HOURS_MAX_LENGTH = 200;
export const REGION_MAX_LENGTH = 30;
export const NOTICE_TITLE_MAX_LENGTH = 100;
export const NOTICE_BODY_MAX_LENGTH = 5000;

/** 보호소 목록 정렬 */
export const SHELTER_SORTS = ['URGENT', 'SPONSORS', 'NAME'] as const;
export type ShelterSort = (typeof SHELTER_SORTS)[number];
