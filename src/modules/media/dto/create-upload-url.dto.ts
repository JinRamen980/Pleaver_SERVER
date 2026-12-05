import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsString, MaxLength, Min } from 'class-validator';
import type { MediaPurpose, MediaType } from '../../../generated/prisma/client.js';
import { MEDIA_PURPOSES, MEDIA_TYPES } from '../media.constants.js';

export class CreateUploadUrlDto {
  /** 용도 (PROFILE: 프로필·채널 이미지, MESSAGE: 채팅, POST: 게시물·동물 사진, DOCUMENT: 증빙 서류) */
  @ApiProperty({ enum: MEDIA_PURPOSES })
  @IsIn(MEDIA_PURPOSES)
  purpose: MediaPurpose;

  /** 형식 (IMAGE 20MB · VIDEO 500MB · AUDIO 50MB · DOCUMENT 10MB) */
  @ApiProperty({ enum: MEDIA_TYPES })
  @IsIn(MEDIA_TYPES)
  type: MediaType;

  /** MIME 타입. 업로드할 때 같은 Content-Type 헤더를 보내야 한다 */
  @ApiProperty({ example: 'image/jpeg' })
  @IsString()
  @MaxLength(100)
  contentType: string;

  /** 파일 크기 (바이트). 업로드할 때 같은 Content-Length여야 한다 */
  @ApiProperty({ example: 2048000 })
  @IsInt()
  @Min(1)
  size: number;
}

export class UploadUrlResponseDto {
  /** 업로드 후 다른 API에 전달할 파일 ID (24시간 안에 쓰지 않으면 삭제) */
  mediaId: string;

  /** Presigned PUT URL. Content-Type · Content-Length 헤더를 요청 값과 같게 보낸다 */
  uploadUrl: string;

  /** URL 유효 시간 (초) */
  expiresIn: number;

  /** URL 만료 시각 */
  expiresAt: Date;
}
