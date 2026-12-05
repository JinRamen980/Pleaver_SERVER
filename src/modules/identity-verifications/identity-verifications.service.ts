import { Injectable, Logger } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { PortOneApiError, PortOneClient } from '../../infra/portone/portone.client.js';
import type { PortOneIdentityVerification } from '../../infra/portone/portone.types.js';
import { UsersService } from '../users/users.service.js';
import { IdentityVerificationResponseDto } from './dto/identity-verification-response.dto.js';

/**
 * 휴대폰 본인인증 (PortOne V2). 클라이언트가 PortOne SDK로 인증을 마치면 ID를 넘기고,
 * 서버가 PortOne에 다시 조회해 VERIFIED인지 확인한 뒤 사용자에 저장한다.
 * 이름·전화번호 등 인증된 개인정보는 저장하지도 로그에 남기지도 않는다.
 */
@Injectable()
export class IdentityVerificationsService {
  private readonly logger = new Logger(IdentityVerificationsService.name);

  constructor(
    private readonly portOne: PortOneClient,
    private readonly usersService: UsersService,
  ) {}

  async verify(
    userId: string,
    identityVerificationId: string,
    now = new Date(),
  ): Promise<IdentityVerificationResponseDto> {
    const saved = await this.usersService.getIdentityVerification(userId);
    if (saved?.identityVerificationId === identityVerificationId) {
      return IdentityVerificationResponseDto.from(identityVerificationId, saved.verifiedAt);
    }

    const verification = await this.fetch(identityVerificationId);
    if (verification.status !== 'VERIFIED') {
      throw new AppException(ErrorCode.IDENTITY_VERIFICATION_FAILED);
    }

    await this.usersService.saveIdentityVerification(userId, identityVerificationId, now);
    return IdentityVerificationResponseDto.from(identityVerificationId, now);
  }

  private async fetch(identityVerificationId: string): Promise<PortOneIdentityVerification> {
    try {
      return await this.portOne.getIdentityVerification(identityVerificationId);
    } catch (error) {
      if (!(error instanceof PortOneApiError)) throw error;
      if (error.status === 404 || error.status === 400) {
        throw new AppException(ErrorCode.IDENTITY_VERIFICATION_NOT_FOUND);
      }
      // 401·403 등은 서버 설정(API Secret) 문제
      this.logger.warn(`PortOne 본인인증 조회 실패 (${error.status} ${error.type ?? ''})`);
      throw new AppException(ErrorCode.PORTONE_UNAVAILABLE);
    }
  }
}
