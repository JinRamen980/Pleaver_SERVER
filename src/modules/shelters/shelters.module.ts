import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { SheltersRepository } from './shelters.repository.js';
import { SheltersService } from './shelters.service.js';

/**
 * 보호소 입점 · 채널. 다른 모듈은 SheltersModule을 import하고 SheltersService로만 보호소를 읽는다.
 */
@Module({
  imports: [MediaModule],
  providers: [SheltersService, SheltersRepository],
  exports: [SheltersService],
})
export class SheltersModule {}
