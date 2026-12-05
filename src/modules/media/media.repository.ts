import { Injectable } from '@nestjs/common';
import type { MediaPurpose, MediaType, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

const MEDIA_SELECT = {
  id: true,
  ownerUserId: true,
  purpose: true,
  type: true,
  contentType: true,
  size: true,
  storageKey: true,
  status: true,
  width: true,
  height: true,
  durationMs: true,
  thumbnailKey: true,
} satisfies Prisma.MediaSelect;

export type MediaRecord = Prisma.MediaGetPayload<{ select: typeof MEDIA_SELECT }>;

export interface NewMedia {
  id: string;
  ownerUserId: string;
  purpose: MediaPurpose;
  type: MediaType;
  contentType: string;
  size: number;
  storageKey: string;
}

export interface OwnedMediaFilter {
  purposes?: readonly MediaPurpose[];
  types?: readonly MediaType[];
}

@Injectable()
export class MediaRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(media: NewMedia): Promise<void> {
    await this.prisma.media.create({ data: media });
  }

  /** 본인 소유의 삭제되지 않은 파일 */
  findOwned(ownerUserId: string, ids: string[], filter: OwnedMediaFilter): Promise<MediaRecord[]> {
    return this.prisma.media.findMany({
      where: {
        id: { in: ids },
        ownerUserId,
        status: { not: 'DELETED' },
        ...(filter.purposes && { purpose: { in: [...filter.purposes] } }),
        ...(filter.types && { type: { in: [...filter.types] } }),
      },
      select: MEDIA_SELECT,
    });
  }

  /** PENDING 파일을 ATTACHED로 바꾼다 (이미 연결된 파일은 그대로) */
  async markAttached(ids: string[], at: Date): Promise<void> {
    await this.prisma.media.updateMany({
      where: { id: { in: ids }, status: 'PENDING' },
      data: { status: 'ATTACHED', attachedAt: at },
    });
  }
}
