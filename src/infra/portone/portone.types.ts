/** PortOne V2 본인인증 결과의 인증된 고객 정보 (필요한 필드만) */
export interface PortOneVerifiedCustomer {
  id?: string;
  name: string;
  phoneNumber?: string;
  /** yyyy-MM-dd */
  birthDate?: string;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  isForeigner?: boolean;
  ci?: string;
  di?: string;
}

/** PortOne V2 본인인증 단건 조회 응답 (GET /identity-verifications/{id}) */
export interface PortOneIdentityVerification {
  /** READY: 요청만 됨, VERIFIED: 인증 완료, FAILED: 실패 */
  status: 'READY' | 'VERIFIED' | 'FAILED';
  id: string;
  verifiedCustomer?: PortOneVerifiedCustomer;
  requestedAt?: string;
  verifiedAt?: string;
  updatedAt?: string;
}
