import { Global, Module } from '@nestjs/common';
import { DiscordService } from './discord.service.js';

/** Discord 웹훅 알림 (에러 · 서비스 이벤트). 어디서든 `DiscordService`를 주입해 쓴다. */
@Global()
@Module({
  providers: [DiscordService],
  exports: [DiscordService],
})
export class DiscordModule {}
