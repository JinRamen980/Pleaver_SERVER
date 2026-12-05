import { Module } from '@nestjs/common';
import { StorageModule } from '../../infra/storage/storage.module.js';
import { MediaController } from './media.controller.js';
import { MediaRepository } from './media.repository.js';
import { MediaService } from './media.service.js';

/**
 * 공통 미디어 (업로드 URL 발급 · 첨부 · URL 생성).
 * 다른 모듈은 media 테이블을 직접 다루지 않고 MediaService를 쓴다.
 */
@Module({
  imports: [StorageModule],
  controllers: [MediaController],
  providers: [MediaService, MediaRepository],
  exports: [MediaService],
})
export class MediaModule {}
