import { Injectable } from '@nestjs/common';
import { createId } from '../../common/utils/id.js';
import { isUniqueViolation } from '../../common/utils/prisma-error.js';
import type { RegisterDeviceDto } from './dto/register-device.dto.js';
import { DevicesRepository, type PushTargetRecord } from './devices.repository.js';

export type PushTarget = PushTargetRecord;

/**
 * 푸시 토큰(기기) 관리. 다른 모듈(auth 로그아웃, notifications 발송)은 이 서비스로만 기기를 다룬다.
 */
@Injectable()
export class DevicesService {
  constructor(private readonly devicesRepository: DevicesRepository) {}

  /**
   * 푸시 토큰 등록 (upsert). 같은 토큰이 다른 사용자·기기에 있으면 지금 사용자에게 옮긴다.
   * 같은 토큰으로 동시에 들어와 유니크 충돌이 나면 한 번 다시 시도한다.
   */
  async register(userId: string, sessionId: string | undefined, dto: RegisterDeviceDto) {
    const device = {
      newId: createId('dev'),
      userId,
      clientDeviceId: dto.deviceId,
      platform: dto.platform,
      pushToken: dto.pushToken,
      appVersion: dto.appVersion ?? null,
      language: dto.language ?? 'ko',
      sessionId,
    };
    try {
      await this.devicesRepository.upsert(device);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      await this.devicesRepository.upsert(device);
    }
  }

  /** 기기 삭제 (로그아웃) */
  async remove(deviceId: string): Promise<void> {
    await this.devicesRepository.deleteById(deviceId);
  }

  /** FCM이 무효라고 알려 준 토큰 삭제 */
  async removeByPushTokens(pushTokens: string[]): Promise<number> {
    if (!pushTokens.length) return 0;
    return this.devicesRepository.deleteByPushTokens([...new Set(pushTokens)]);
  }

  /** 사용자들의 푸시 대상 기기 */
  async findPushTargets(userIds: string[]): Promise<PushTarget[]> {
    if (!userIds.length) return [];
    return this.devicesRepository.findByUserIds([...new Set(userIds)]);
  }
}
