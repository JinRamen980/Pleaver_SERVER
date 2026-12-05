import { ApiProperty } from '@nestjs/swagger';
import type { MediaType } from '../../../generated/prisma/client.js';
import { MEDIA_TYPES } from '../media.constants.js';

/** 다른 API 응답에 들어가는 첨부 파일 */
export class MediaResponseDto {
  /** 파일 ID */
  id: string;

  @ApiProperty({ enum: MEDIA_TYPES })
  type: MediaType;

  /** MIME 타입 */
  contentType: string;

  /** 파일 URL (CDN). 비공개 파일이거나 스토리지 미설정이면 null */
  @ApiProperty({ type: String, nullable: true })
  url: string | null;

  /** 영상 썸네일 URL */
  @ApiProperty({ type: String, nullable: true })
  thumbnailUrl: string | null;

  @ApiProperty({ type: Number, nullable: true })
  width: number | null;

  @ApiProperty({ type: Number, nullable: true })
  height: number | null;

  /** 영상·음성 길이 (ms) */
  @ApiProperty({ type: Number, nullable: true })
  durationMs: number | null;

  static from(
    media: MediaDtoSource,
    urls: { url: string | null; thumbnailUrl: string | null },
  ): MediaResponseDto {
    const dto = new MediaResponseDto();
    dto.id = media.id;
    dto.type = media.type;
    dto.contentType = media.contentType;
    dto.url = urls.url;
    dto.thumbnailUrl = urls.thumbnailUrl;
    dto.width = media.width;
    dto.height = media.height;
    dto.durationMs = media.durationMs;
    return dto;
  }
}

export interface MediaDtoSource {
  id: string;
  type: MediaType;
  contentType: string;
  width: number | null;
  height: number | null;
  durationMs: number | null;
}
