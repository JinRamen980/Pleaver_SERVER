import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { SheltersModule } from '../shelters/shelters.module.js';
import { CommunityAccessRepository } from './community-access.repository.js';
import { CommunityAccessService } from './community-access.service.js';
import { CommunityPostsController } from './community-posts.controller.js';
import { CommunityPostsRepository } from './community-posts.repository.js';
import { CommunityPostsService } from './community-posts.service.js';

/** 후원자 커뮤니티 게시판 (MVP: 게시글 · 좋아요) */
@Module({
  imports: [MediaModule, SheltersModule],
  controllers: [CommunityPostsController],
  providers: [
    CommunityPostsService,
    CommunityPostsRepository,
    CommunityAccessService,
    CommunityAccessRepository,
  ],
})
export class CommunityModule {}
