import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { createId } from '../../common/utils/id.js';
import type { MediaPurpose, MediaType } from '../../generated/prisma/client.js';
import { ObjectStorage } from '../../infra/storage/object-storage.js';
import type { CreateUploadUrlDto, UploadUrlResponseDto } from './dto/create-upload-url.dto.js';
import { MediaResponseDto, type MediaDtoSource } from './dto/media-response.dto.js';
import {
  DOWNLOAD_URL_EXPIRES_IN,
  MEDIA_CONTENT_TYPES,
  MEDIA_MAX_SIZE,
  MEDIA_PURPOSE_TYPES,
  PRIVATE_MEDIA_PURPOSES,
  UPLOAD_URL_EXPIRES_IN,
} from './media.constants.js';
import { type MediaRecord, MediaRepository } from './media.repository.js';

export interface MediaFilter {
  /** 허용 용도 (하나 또는 여러 개) */
  purpose?: MediaPurpose | readonly MediaPurpose[];
  /** 허용 형식 */
  type?: MediaType | readonly MediaType[];
}

/** URL을 만들 때 필요한 파일 정보 */
export interface MediaUrlSource {
  purpose: MediaPurpose;
  storageKey: string;
  thumbnailKey?: string | null;
}

export type OwnedMedia = MediaRecord;

const toList = <T>(value: T | readonly T[] | undefined): readonly T[] | undefined =>
  value === undefined ? undefined : Array.isArray(value) ? value : [value as T];

/**
 * 파일 업로드 (Presigned URL) · 다른 모듈의 첨부 처리 · URL 생성.
 * 다른 모듈은 mediaId를 받으면 getOwnedMedia로 확인하고, 참조를 저장하기 전에 attach를 호출한다.
 * (attach 후 저장이 실패하면 쓰이지 않는 ATTACHED 파일만 남고, 반대 순서면 참조된 파일이 정리될 수 있다)
 */
@Injectable()
export class MediaService {
  constructor(
    private readonly mediaRepository: MediaRepository,
    private readonly storage: ObjectStorage,
  ) {}

  /** 업로드 URL 발급: 형식·크기를 검사하고 PENDING 파일을 만든다 */
  async createUploadUrl(
    userId: string,
    dto: CreateUploadUrlDto,
    now = new Date(),
  ): Promise<UploadUrlResponseDto> {
    const contentType = dto.contentType.trim().toLowerCase();
    const extension = MEDIA_CONTENT_TYPES[dto.type][contentType];
    if (!extension || !MEDIA_PURPOSE_TYPES[dto.purpose].includes(dto.type)) {
      throw new AppException(ErrorCode.UNSUPPORTED_TYPE);
    }
    if (dto.size > MEDIA_MAX_SIZE[dto.type]) throw new AppException(ErrorCode.FILE_TOO_LARGE);
    if (!this.storage.isConfigured()) throw new AppException(ErrorCode.STORAGE_UNAVAILABLE);

    const id = createId('med');
    const storageKey = this.buildStorageKey(dto.purpose, id, extension, now);
    const uploadUrl = await this.storage.createUploadUrl({
      key: storageKey,
      contentType,
      contentLength: dto.size,
      expiresIn: UPLOAD_URL_EXPIRES_IN,
    });
    await this.mediaRepository.create({
      id,
      ownerUserId: userId,
      purpose: dto.purpose,
      type: dto.type,
      contentType,
      size: dto.size,
      storageKey,
    });

    return {
      mediaId: id,
      uploadUrl,
      expiresIn: UPLOAD_URL_EXPIRES_IN,
      expiresAt: new Date(now.getTime() + UPLOAD_URL_EXPIRES_IN * 1000),
    };
  }

  /**
   * 본인이 올린 파일들을 확인한다. 하나라도 없거나(남의 파일·삭제·용도/형식 불일치) 하면 404 MEDIA_NOT_FOUND.
   * 결과는 요청한 ids 순서(중복 제거)로 돌려준다.
   */
  async getOwnedMedia(
    userId: string,
    ids: readonly string[],
    filter: MediaFilter = {},
  ): Promise<OwnedMedia[]> {
    const uniqueIds = [...new Set(ids)];
    if (!uniqueIds.length) return [];
    const found = await this.mediaRepository.findOwned(userId, uniqueIds, {
      purposes: toList(filter.purpose),
      types: toList(filter.type),
    });
    const byId = new Map(found.map((media) => [media.id, media]));
    return uniqueIds.map((id) => {
      const media = byId.get(id);
      if (!media) throw new AppException(ErrorCode.MEDIA_NOT_FOUND);
      return media;
    });
  }

  /** 파일을 리소스에 연결된 상태로 바꾼다 (24시간 미사용 정리 대상에서 빠진다) */
  async attach(ids: readonly string[], now = new Date()): Promise<void> {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length) await this.mediaRepository.markAttached(uniqueIds, now);
  }

  /** 공개 파일 URL (CDN). 비공개 용도이거나 스토리지 미설정이면 null */
  urlFor(media: MediaUrlSource | null | undefined): string | null {
    if (!media || PRIVATE_MEDIA_PURPOSES.includes(media.purpose)) return null;
    return this.storage.publicUrl(media.storageKey);
  }

  /** 비공개 파일(증빙 서류 등)을 잠시 열람할 서명 URL. 권한 확인은 호출하는 쪽 몫이다 */
  signedUrlFor(media: Pick<MediaUrlSource, 'storageKey'>): Promise<string> {
    return this.storage.createDownloadUrl(media.storageKey, DOWNLOAD_URL_EXPIRES_IN);
  }

  toDto(media: MediaDtoSource & MediaUrlSource): MediaResponseDto {
    const thumbnailUrl =
      media.thumbnailKey && !PRIVATE_MEDIA_PURPOSES.includes(media.purpose)
        ? this.storage.publicUrl(media.thumbnailKey)
        : null;
    return MediaResponseDto.from(media, { url: this.urlFor(media), thumbnailUrl });
  }

  /** 공개 파일은 public/, 비공개 파일은 private/ 아래에 둔다 (CloudFront는 public/만 연다) */
  private buildStorageKey(purpose: MediaPurpose, id: string, extension: string, now: Date) {
    const visibility = PRIVATE_MEDIA_PURPOSES.includes(purpose) ? 'private' : 'public';
    const month = now.toISOString().slice(0, 7).replace('-', '');
    return `${visibility}/${purpose.toLowerCase()}/${month}/${id}.${extension}`;
  }
}
