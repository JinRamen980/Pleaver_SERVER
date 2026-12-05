import { Injectable } from '@nestjs/common';
import type { CursorPage } from '../../common/dto/cursor-pagination.dto.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { MediaService } from '../media/media.service.js';
import {
  type MyShelterChannelResponseDto,
  type MyShelterSponsorshipDto,
  type ShelterChannelResponseDto,
  type ShelterListItemDto,
  type ShelterStats,
} from './dto/shelter-channel-response.dto.js';
import type { ShelterSearchQueryDto } from './dto/shelter-search-query.dto.js';
import type { UpdateShelterChannelDto } from './dto/update-shelter-channel.dto.js';
import {
  type ShelterChannelRecord,
  type ShelterSearchKey,
  type ShelterSearchRow,
  SheltersRepository,
  type SponsorshipSummaryRecord,
} from './shelters.repository.js';
import type { ShelterSort } from './shelters.constants.js';
import { isPublicShelter, SheltersService, toRegion } from './shelters.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const EMPTY_STATS: ShelterStats = {
  animalCount: 0,
  urgentAnimalCount: 0,
  sponsorCount: 0,
  isLive: false,
};

/** 후원 일수 (시작한 날 = 1일째) */
export const sponsoredDays = (startedAt: Date, now: Date): number =>
  Math.max(1, Math.floor((now.getTime() - startedAt.getTime()) / DAY_MS) + 1);

const sortValue = (row: ShelterSearchRow, sort: ShelterSort): number | string => {
  switch (sort) {
    case 'URGENT':
      return row.urgentAnimalCount;
    case 'SPONSORS':
      return row.sponsorCount;
    case 'NAME':
      return row.name;
  }
};

/** 커서 = base64url(JSON [정렬 기준 값, id]) */
export const encodeShelterCursor = (key: ShelterSearchKey): string =>
  Buffer.from(JSON.stringify([key.value, key.id])).toString('base64url');

/** 정렬과 맞지 않거나 깨진 커서면 400 INVALID_INPUT */
export const decodeShelterCursor = (cursor: string, sort: ShelterSort): ShelterSearchKey => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    parsed = null;
  }
  const expectedType = sort === 'NAME' ? 'string' : 'number';
  if (
    !Array.isArray(parsed) ||
    parsed.length !== 2 ||
    typeof parsed[0] !== expectedType ||
    typeof parsed[1] !== 'string' ||
    (expectedType === 'number' && !Number.isInteger(parsed[0]))
  ) {
    throw new AppException(ErrorCode.INVALID_INPUT, '잘못된 커서입니다.');
  }
  return { value: parsed[0] as number | string, id: parsed[1] };
};

/** 빈 문자열은 지운다 (null) */
const emptyToNull = (value: string | undefined): string | null | undefined =>
  value === undefined ? undefined : value || null;

/**
 * 보호소 채널 설정 · 조회 · 검색.
 * 비공개·운영 정지 채널은 보호소 본인 외에는 404로 숨긴다.
 */
@Injectable()
export class ShelterChannelsService {
  constructor(
    private readonly sheltersRepository: SheltersRepository,
    private readonly sheltersService: SheltersService,
    private readonly mediaService: MediaService,
  ) {}

  /** 내 채널 (설정 화면) */
  async getMyChannel(userId: string, now = new Date()): Promise<MyShelterChannelResponseDto> {
    const { id } = await this.sheltersService.getMyShelter(userId, now);
    const channel = await this.sheltersRepository.findChannelById(id);
    if (!channel) throw new AppException(ErrorCode.SHELTER_NOT_FOUND);
    return this.toMyChannel(channel, await this.statsOf(id, now), now);
  }

  /** 채널 설정. 운영 정지 중이면 403 SHELTER_SUSPENDED */
  async updateMyChannel(
    userId: string,
    dto: UpdateShelterChannelDto,
    now = new Date(),
  ): Promise<MyShelterChannelResponseDto> {
    const { id } = await this.sheltersService.getMyActiveShelter(userId, now);

    const imageIds = [dto.profileImageMediaId, dto.bannerImageMediaId].filter(
      (mediaId): mediaId is string => typeof mediaId === 'string',
    );
    await this.mediaService.getOwnedMedia(userId, imageIds, { purpose: 'PROFILE', type: 'IMAGE' });

    const data: Prisma.ShelterUncheckedUpdateInput = {
      name: dto.name,
      intro: emptyToNull(dto.intro),
      contact: dto.contact,
      sido: dto.sido,
      sigungu: dto.sigungu,
      profileImageId: dto.profileImageMediaId,
      bannerImageId: dto.bannerImageMediaId,
      showDetailAddress: dto.showDetailAddress,
      allowMediaSave: dto.allowMediaSave,
      welcomeMessage: emptyToNull(dto.welcomeMessage),
      consultationHours: emptyToNull(dto.consultationHours),
      isPublished: dto.isPublished,
      // 직접 공개하면 운영자가 정한 공개 예정 시각을 기다리지 않는다
      ...(dto.isPublished === true && { publishAt: null }),
    };
    const channel = await this.sheltersRepository.updateChannel(id, data);
    await this.mediaService.attach(imageIds, now);
    return this.toMyChannel(channel, await this.statsOf(id, now), now);
  }

  /** 채널 조회 (공개). viewerId가 있으면 내 후원 정보를 함께 준다 */
  async getChannel(
    shelterId: string,
    viewerId: string | undefined,
    now = new Date(),
  ): Promise<ShelterChannelResponseDto> {
    const channel = await this.sheltersRepository.findChannelById(shelterId);
    const isOwner = channel !== null && viewerId === channel.ownerUserId;
    if (!channel || (!isOwner && !isPublicShelter(channel, now))) {
      throw new AppException(ErrorCode.SHELTER_NOT_FOUND);
    }
    const [stats, sponsorship] = await Promise.all([
      this.statsOf(shelterId, now),
      viewerId && !isOwner
        ? this.sheltersRepository.findCurrentSponsorship(viewerId, shelterId, now)
        : null,
    ]);
    return this.toChannel(channel, stats, { isOwner, sponsorship, now });
  }

  /** 공개 보호소 검색 · 지역별 목록 */
  async search(
    query: ShelterSearchQueryDto,
    now = new Date(),
  ): Promise<CursorPage<ShelterListItemDto>> {
    const after = query.cursor ? decodeShelterCursor(query.cursor, query.sort) : undefined;
    const rows = await this.sheltersRepository.searchPublic(
      {
        query: query.query || undefined,
        sido: query.sido || undefined,
        sigungu: query.sigungu || undefined,
      },
      query.sort,
      after,
      query.limit + 1,
      now,
    );
    const hasNext = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    const summaries = new Map(
      (await this.sheltersRepository.findSummariesByIds(page.map((row) => row.id))).map(
        (summary) => [summary.id, summary],
      ),
    );

    const items = page.flatMap((row): ShelterListItemDto[] => {
      const summary = summaries.get(row.id);
      if (!summary) return [];
      return [
        {
          shelterId: row.id,
          name: summary.name,
          verified: summary.verified,
          region: toRegion(summary),
          profileImageUrl: this.mediaService.urlFor(summary.profileImage),
          animalCount: row.animalCount,
          urgentAnimalCount: row.urgentAnimalCount,
          sponsorCount: row.sponsorCount,
          isLive: row.isLive,
        },
      ];
    });
    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        hasNext && last
          ? encodeShelterCursor({ value: sortValue(last, query.sort), id: last.id })
          : null,
      hasNext,
    };
  }

  private async statsOf(shelterId: string, now: Date): Promise<ShelterStats> {
    const stats = await this.sheltersRepository.findStats([shelterId], now);
    return stats.get(shelterId) ?? EMPTY_STATS;
  }

  private toChannel(
    channel: ShelterChannelRecord,
    stats: ShelterStats,
    options: { isOwner: boolean; sponsorship: SponsorshipSummaryRecord | null; now: Date },
  ): ShelterChannelResponseDto {
    const { sponsorship, now } = options;
    const mySponsorship: MyShelterSponsorshipDto | null = sponsorship && {
      status: sponsorship.status,
      monthlyAmount: sponsorship.monthlyAmount,
      sponsoredDays: sponsoredDays(sponsorship.startedAt, now),
    };
    return {
      shelterId: channel.id,
      name: channel.name,
      verified: channel.verified,
      operationType: channel.operationType,
      intro: channel.intro,
      region: toRegion(channel),
      address: channel.showDetailAddress || options.isOwner ? channel.address : null,
      contact: channel.contact,
      profileImageUrl: this.mediaService.urlFor(channel.profileImage),
      bannerImageUrl: this.mediaService.urlFor(channel.bannerImage),
      consultationHours: channel.consultationHours,
      ...stats,
      mySponsorship,
    };
  }

  private toMyChannel(
    channel: ShelterChannelRecord,
    stats: ShelterStats,
    now: Date,
  ): MyShelterChannelResponseDto {
    return {
      ...this.toChannel(channel, stats, { isOwner: true, sponsorship: null, now }),
      showDetailAddress: channel.showDetailAddress,
      allowMediaSave: channel.allowMediaSave,
      welcomeMessage: channel.welcomeMessage,
      isPublished: channel.isPublished,
      publishAt: channel.publishAt,
      isPublic: isPublicShelter(channel, now),
    };
  }
}
