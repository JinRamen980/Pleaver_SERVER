import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { UsersController } from './users.controller.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

/** 회원 (프로필·가입 정보·탈퇴). 다른 모듈은 UsersService로만 사용자 정보를 읽는다 */
@Module({
  imports: [MediaModule],
  controllers: [UsersController],
  providers: [UsersService, UsersRepository],
  exports: [UsersService],
})
export class UsersModule {}
