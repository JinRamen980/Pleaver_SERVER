import { Injectable } from '@nestjs/common';
import type { DevicePlatform } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

export interface DeviceUpsert {
  /** 새로 만들 때 쓸 ID */
  newId: string;
  userId: string;
  clientDeviceId: string;
  platform: DevicePlatform;
  pushToken: string;
  appVersion: string | null;
  language: string;
  /** 이 기기와 연결할 로그인 세션 (로그아웃 시 푸시 토큰 삭제용) */
  sessionId?: string;
}

export interface PushTargetRecord {
  id: string;
  userId: string;
  platform: DevicePlatform;
  pushToken: string;
  language: string;
}

@Injectable()
export class DevicesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 한 트랜잭션에서: 같은 토큰을 가진 다른 기기 행(다른 사용자 포함)을 지우고,
   * (사용자, 기기 식별자) 기준으로 upsert한 뒤 세션에 기기를 연결한다. 기기 ID를 돌려준다.
   */
  upsert(device: DeviceUpsert): Promise<string> {
    const { newId, sessionId, userId, clientDeviceId, ...fields } = device;
    return this.prisma.$transaction(async (tx) => {
      await tx.device.deleteMany({
        where: { pushToken: fields.pushToken, NOT: { userId, clientDeviceId } },
      });
      const saved = await tx.device.upsert({
        where: { userId_clientDeviceId: { userId, clientDeviceId } },
        create: { id: newId, userId, clientDeviceId, ...fields },
        update: fields,
        select: { id: true },
      });
      if (sessionId) {
        // auth_sessions.device_id 연결은 기기 등록의 일부라 여기서 함께 처리한다
        await tx.authSession.updateMany({
          where: { id: sessionId, userId, revokedAt: null },
          data: { deviceId: saved.id },
        });
      }
      return saved.id;
    });
  }

  async deleteById(id: string): Promise<void> {
    await this.prisma.device.deleteMany({ where: { id } });
  }

  async deleteByPushTokens(pushTokens: string[]): Promise<number> {
    const { count } = await this.prisma.device.deleteMany({
      where: { pushToken: { in: pushTokens } },
    });
    return count;
  }

  findByUserIds(userIds: string[]): Promise<PushTargetRecord[]> {
    return this.prisma.device.findMany({
      where: { userId: { in: userIds } },
      select: { id: true, userId: true, platform: true, pushToken: true, language: true },
    });
  }
}
