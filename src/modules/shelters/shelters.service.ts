import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import type { ShelterAdminStatus } from '../../generated/prisma/client.js';
import { MediaService } from '../media/media.service.js';
import { type ShelterSummaryRecord, SheltersRepository } from './shelters.repository.js';

/** 다른 모듈에 보여 줄 보호소 요약 */
export interface ShelterSummary {
  id: string;
  name: string;
  /** 인증 배지 */
  verified: boolean;
  /** "광주광역시 광산구" */
  region: string;
  profileImageUrl: string | null;
}

/** 보호소 운영자 본인의 보호소 (보호소 전용 API에서 쓴다) */
export interface MyShelter extends ShelterSummary {
  ownerUserId: string;
  adminStatus: ShelterAdminStatus;
  /** 공개 설정 + 공개 예정 시각이 지났고 운영 정지가 아님 */
  isPublic: boolean;
  allowMediaSave: boolean;
  welcomeMessage: string | null;
}

/** 공개 보호소 (후원·채팅 등 후원자 기능의 대상) */
export type PublicShelter = MyShelter;

/**
 * 보호소 채널. 다른 모듈(animals, sponsorships, chats, lives, posts...)은 이 서비스로만 보호소를 읽는다.
 * - 보호소 전용 API: getMyShelter / getMyShelterId (운영 정지 시 쓰기를 막으려면 getMyActiveShelter)
 * - 후원자 대상 API: assertPublished / findPublicById
 * - 목록 표시: findSummariesByIds
 */
@Injectable()
export class SheltersService {
  constructor(
    private readonly sheltersRepository: SheltersRepository,
    private readonly mediaService: MediaService,
  ) {}

  // ── 다른 모듈용 ───────────────────────────────

  /** 로그인한 보호소 운영자의 보호소. 보호소가 없으면 404 SHELTER_NOT_FOUND */
  async getMyShelter(userId: string, now = new Date()): Promise<MyShelter> {
    const shelter = await this.sheltersRepository.findSummaryByOwner(userId);
    if (!shelter) throw new AppException(ErrorCode.SHELTER_NOT_FOUND);
    return this.toMyShelter(shelter, now);
  }

  async getMyShelterId(userId: string): Promise<string> {
    return (await this.getMyShelter(userId)).id;
  }

  /** 운영 정지된 보호소면 403 SHELTER_SUSPENDED (메시지 발송·라이브 등 쓰기 API) */
  async getMyActiveShelter(userId: string, now = new Date()): Promise<MyShelter> {
    const shelter = await this.getMyShelter(userId, now);
    if (shelter.adminStatus === 'SUSPENDED') throw new AppException(ErrorCode.SHELTER_SUSPENDED);
    return shelter;
  }

  /** 공개 보호소. 없거나 비공개·운영 정지면 null */
  async findPublicById(shelterId: string, now = new Date()): Promise<PublicShelter | null> {
    const shelter = await this.sheltersRepository.findSummaryById(shelterId);
    if (!shelter) return null;
    const result = this.toMyShelter(shelter, now);
    return result.isPublic ? result : null;
  }

  /** 공개 보호소가 아니면 404 SHELTER_NOT_FOUND (후원 시작·채팅 입장 등) */
  async assertPublished(shelterId: string, now = new Date()): Promise<PublicShelter> {
    const shelter = await this.findPublicById(shelterId, now);
    if (!shelter) throw new AppException(ErrorCode.SHELTER_NOT_FOUND);
    return shelter;
  }

  /** 보호소 요약 (공개 여부와 관계없이, 요청한 순서 · 없는 ID는 빠진다) */
  async findSummariesByIds(shelterIds: string[]): Promise<ShelterSummary[]> {
    const ids = [...new Set(shelterIds)];
    if (!ids.length) return [];
    const shelters = await this.sheltersRepository.findSummariesByIds(ids);
    const byId = new Map(shelters.map((shelter) => [shelter.id, this.toSummary(shelter)]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  private toSummary(shelter: ShelterSummaryRecord): ShelterSummary {
    return {
      id: shelter.id,
      name: shelter.name,
      verified: shelter.verified,
      region: toRegion(shelter),
      profileImageUrl: this.mediaService.urlFor(shelter.profileImage),
    };
  }

  private toMyShelter(shelter: ShelterSummaryRecord, now: Date): MyShelter {
    return {
      ...this.toSummary(shelter),
      ownerUserId: shelter.ownerUserId,
      adminStatus: shelter.adminStatus,
      isPublic: isPublicShelter(shelter, now),
      allowMediaSave: shelter.allowMediaSave,
      welcomeMessage: shelter.welcomeMessage,
    };
  }
}

/** "시·도 시·군·구" */
export const toRegion = (shelter: { sido: string; sigungu: string }): string =>
  [shelter.sido, shelter.sigungu].filter(Boolean).join(' ');

/** publicShelterWhere와 같은 조건 (메모리에서 판단) */
export const isPublicShelter = (
  shelter: { isPublished: boolean; publishAt: Date | null; adminStatus: ShelterAdminStatus },
  now: Date,
): boolean =>
  shelter.isPublished &&
  shelter.adminStatus !== 'SUSPENDED' &&
  (!shelter.publishAt || shelter.publishAt <= now);
