import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminShelterApplicationsController } from './admin-shelter-applications.controller.js';
import { ShelterApplicationsController } from './shelter-applications.controller.js';
import { ShelterChannelsService } from './shelter-channels.service.js';
import { SheltersController } from './shelters.controller.js';
import { ShelterApplicationsRepository } from './shelter-applications.repository.js';
import { ShelterApplicationsService } from './shelter-applications.service.js';
import { ShelterNotifier } from './shelter-notifier.js';
import { SheltersRepository } from './shelters.repository.js';
import { SheltersService } from './shelters.service.js';

/**
 * 보호소 입점 · 채널. 다른 모듈은 SheltersModule을 import하고 SheltersService로만 보호소를 읽는다.
 */
@Module({
  imports: [MediaModule, UsersModule, NotificationsModule],
  controllers: [
    SheltersController,
    ShelterApplicationsController,
    AdminShelterApplicationsController,
  ],
  providers: [
    SheltersService,
    SheltersRepository,
    ShelterChannelsService,
    ShelterApplicationsService,
    ShelterApplicationsRepository,
    ShelterNotifier,
  ],
  exports: [SheltersService],
})
export class SheltersModule {}
