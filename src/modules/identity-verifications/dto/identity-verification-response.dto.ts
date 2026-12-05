/** 본인인증 확인 결과 */
export class IdentityVerificationResponseDto {
  /** PortOne 본인인증 ID (입점·입양 신청에 그대로 넘긴다) */
  identityVerificationId: string;

  /** 항상 true (인증되지 않았으면 에러) */
  verified: boolean;

  /** 서버가 인증을 확인해 저장한 시각 */
  verifiedAt: Date;

  static from(identityVerificationId: string, verifiedAt: Date): IdentityVerificationResponseDto {
    const dto = new IdentityVerificationResponseDto();
    dto.identityVerificationId = identityVerificationId;
    dto.verified = true;
    dto.verifiedAt = verifiedAt;
    return dto;
  }
}
