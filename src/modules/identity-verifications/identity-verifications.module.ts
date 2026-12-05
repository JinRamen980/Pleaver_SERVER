import { Module } from '@nestjs/common';
import { PortOneModule } from '../../infra/portone/portone.module.js';
import { UsersModule } from '../users/users.module.js';
import { IdentityVerificationsController } from './identity-verifications.controller.js';
import { IdentityVerificationsService } from './identity-verifications.service.js';

/** 휴대폰 본인인증 (PortOne V2). 결과는 users에 저장하고 UsersService.isIdentityVerified로 확인한다 */
@Module({
  imports: [PortOneModule, UsersModule],
  controllers: [IdentityVerificationsController],
  providers: [IdentityVerificationsService],
})
export class IdentityVerificationsModule {}
