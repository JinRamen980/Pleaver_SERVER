import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { isForeignKeyViolation } from '../../common/utils/prisma-error.js';
import { PushSender } from '../../infra/push/push-sender.js';
import { QueueName } from '../../infra/queue/queue.constants.js';
import { DevicesService } from '../devices/devices.service.js';
import { MediaService } from '../media/media.service.js';
import { UsersService } from '../users/users.service.js';
import {
  NotificationSettingsResponseDto,
  type ShelterNotificationSettingResponseDto,
} from './dto/notification-settings-response.dto.js';
import type { UpdateNotificationSettingsDto } from './dto/update-notification-settings.dto.js';
import {
  type NotificationCategory,
  PUSH_JOB_BATCH_SIZE,
  SHELTER_CATEGORY_FIELD,
  USER_CATEGORY_FIELD,
} from './notifications.constants.js';
import {
  type ShelterSettingChange,
  type ShelterSettingValues,
  type ShelterSummaryRecord,
  NotificationsRepository,
  type UserSettingValues,
} from './notifications.repository.js';

/** 다른 모듈이 푸시를 보낼 때 넘기는 값 */
export interface PushNotificationInput {
  /**
   * 중복 발송 방지 키 (예: 메시지 ID). 분류와 함께 작업 ID가 되어 같은 키는 한 번만 큐에 들어간다.
   * BullMQ 작업 ID 규칙 때문에 `:`는 `_`로 바뀐다
   */
  key: string;
  userIds: string[];
  category: NotificationCategory;
  /** 보호소별 설정을 확인하는 분류(MESSAGE · LIVE · POST · ADOPTION)면 필수 */
  shelterId?: string;
  title: string;
  body: string;
  /** 클라이언트에 넘길 데이터 (문자열 값만) */
  data?: Record<string, string>;
  /** 웹 푸시를 눌렀을 때 열 주소 */
  link?: string;
}

/** notification-push 작업 데이터 (수신자는 최대 PUSH_JOB_BATCH_SIZE명) */
export type PushJobData = Omit<PushNotificationInput, 'key'>;

export interface PushDispatchResult {
  recipients: number;
  sent: number;
  failed: number;
  removedTokens: number;
}

const DEFAULT_USER_SETTING: UserSettingValues = {
  pushEnabled: true,
  newFollower: true,
  adoptionStatus: true,
  favoriteAnimal: true,
  nearbyUrgentAnimal: true,
};

const DEFAULT_SHELTER_SETTING: ShelterSettingValues = {
  message: true,
  live: true,
  post: true,
  adoption: true,
};

/**
 * 알림 설정 + 푸시 발송.
 * 다른 모듈(chats, lives, adoptions...)은 enqueue만 호출한다. 실제 필터링·발송은 큐 작업(dispatch)에서 한다.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly notificationsRepository: NotificationsRepository,
    private readonly usersService: UsersService,
    private readonly devicesService: DevicesService,
    private readonly mediaService: MediaService,
    private readonly pushSender: PushSender,
    @InjectQueue(QueueName.NOTIFICATION_PUSH) private readonly pushQueue: Queue<PushJobData>,
  ) {}

  // ── 알림 설정 ─────────────────────────────────

  async getSettings(userId: string, now = new Date()): Promise<NotificationSettingsResponseDto> {
    const [userSetting, marketing, shelterSettings, sponsoredShelters] = await Promise.all([
      this.notificationsRepository.findUserSetting(userId),
      this.usersService.isMarketingAgreed(userId),
      this.notificationsRepository.findShelterSettings(userId),
      this.notificationsRepository.findSponsoredShelters(userId, now),
    ]);

    const shelters = new Map<string, ShelterNotificationSettingResponseDto>();
    for (const shelter of sponsoredShelters) {
      shelters.set(shelter.id, this.toShelterSetting(shelter, DEFAULT_SHELTER_SETTING));
    }
    for (const { shelter, ...values } of shelterSettings) {
      shelters.set(shelter.id, this.toShelterSetting(shelter, values));
    }

    return NotificationSettingsResponseDto.from({
      ...(userSetting ?? DEFAULT_USER_SETTING),
      marketing,
      shelters: [...shelters.values()].sort((a, b) => a.shelterName.localeCompare(b.shelterName)),
    });
  }

  /** 바꾸는 항목만 저장하고 변경된 전체 설정을 돌려준다. 없는 보호소면 404 SHELTER_NOT_FOUND */
  async updateSettings(
    userId: string,
    dto: UpdateNotificationSettingsDto,
    now = new Date(),
  ): Promise<NotificationSettingsResponseDto> {
    const { marketing, shelters = [], ...userFields } = dto;
    const userSetting = Object.fromEntries(
      Object.entries(userFields).filter(([, value]) => value !== undefined),
    ) as Partial<UserSettingValues>;

    // 같은 보호소가 여러 번 오면 합친다 (뒤의 값 우선)
    const byShelter = new Map<string, ShelterSettingChange>();
    for (const { shelterId, ...fields } of shelters) {
      const changes = Object.fromEntries(
        Object.entries(fields).filter(([, value]) => value !== undefined),
      ) as Partial<ShelterSettingValues>;
      byShelter.set(shelterId, { ...byShelter.get(shelterId), ...changes, shelterId });
    }

    if (Object.keys(userSetting).length || byShelter.size) {
      try {
        await this.notificationsRepository.saveSettings(userId, userSetting, [
          ...byShelter.values(),
        ]);
      } catch (error) {
        if (isForeignKeyViolation(error)) throw new AppException(ErrorCode.SHELTER_NOT_FOUND);
        throw error;
      }
    }
    if (marketing !== undefined) {
      await this.usersService.setMarketingAgreement(userId, marketing, now);
    }
    return this.getSettings(userId, now);
  }

  // ── 푸시 발송 ─────────────────────────────────

  /**
   * 푸시를 큐에 넣는다 (API는 기다리지 않는다). 수신자가 많으면 작업을 나눈다.
   * 알림 설정·기기 확인은 작업을 처리할 때 한다.
   */
  async enqueue(input: PushNotificationInput): Promise<void> {
    const { key, userIds, ...payload } = input;
    if (SHELTER_CATEGORY_FIELD[input.category] && !input.shelterId) {
      throw new Error(`${input.category} 푸시에는 shelterId가 필요합니다.`);
    }
    const recipients = [...new Set(userIds)];
    if (!recipients.length) return;

    const baseJobId = `${input.category}-${key}`.replace(/:/g, '_');
    const jobs = [];
    for (let i = 0; i < recipients.length; i += PUSH_JOB_BATCH_SIZE) {
      jobs.push({
        name: input.category,
        data: { ...payload, userIds: recipients.slice(i, i + PUSH_JOB_BATCH_SIZE) },
        opts: { jobId: `${baseJobId}-${i / PUSH_JOB_BATCH_SIZE}` },
      });
    }
    await this.pushQueue.addBulk(jobs);
  }

  /**
   * 큐 작업 처리: 알림 설정으로 수신자를 거르고 기기마다 보낸 뒤, FCM이 무효라고 한 토큰을 지운다.
   * 일시적 실패(RETRYABLE)는 이미 받은 사람에게 다시 가지 않도록 작업을 재시도하지 않고 로그만 남긴다.
   */
  async dispatch(job: PushJobData): Promise<PushDispatchResult> {
    const recipients = await this.filterRecipients(job.userIds, job.category, job.shelterId);
    const targets = await this.devicesService.findPushTargets(recipients);
    if (!targets.length) {
      return { recipients: recipients.length, sent: 0, failed: 0, removedTokens: 0 };
    }

    const results = await this.pushSender.send(
      targets.map((target) => ({
        token: target.pushToken,
        title: job.title,
        body: job.body,
        data: { ...job.data, category: job.category },
        link: job.link,
      })),
    );
    const unregistered = results
      .filter((result) => result.error === 'UNREGISTERED')
      .map((result) => result.token);
    const removedTokens = await this.devicesService.removeByPushTokens(unregistered);

    const sent = results.filter((result) => result.ok).length;
    const retryable = results.filter((result) => result.error === 'RETRYABLE').length;
    if (retryable) {
      this.logger.warn(`푸시 일시적 실패 ${retryable}건 (${job.category})`);
    }
    return { recipients: recipients.length, sent, failed: results.length - sent, removedTokens };
  }

  /** 알림 설정으로 수신자를 거른다 (설정 행이 없으면 기본값 true) */
  async filterRecipients(
    userIds: string[],
    category: NotificationCategory,
    shelterId?: string,
  ): Promise<string[]> {
    const uniqueIds = [...new Set(userIds)];
    if (!uniqueIds.length) return [];

    const shelterField = SHELTER_CATEGORY_FIELD[category];
    const userField = USER_CATEGORY_FIELD[category];
    const { settings, shelterSettings } = await this.notificationsRepository.findPushPreferences(
      uniqueIds,
      shelterField ? shelterId : undefined,
    );
    const settingByUser = new Map(settings.map((setting) => [setting.userId, setting]));
    const shelterSettingByUser = new Map(shelterSettings.map((s) => [s.userId, s]));

    let allowed = uniqueIds.filter((userId) => {
      const setting = settingByUser.get(userId) ?? DEFAULT_USER_SETTING;
      if (!setting.pushEnabled) return false;
      if (userField && !setting[userField]) return false;
      if (shelterField) {
        const shelterSetting = shelterSettingByUser.get(userId) ?? DEFAULT_SHELTER_SETTING;
        if (!shelterSetting[shelterField]) return false;
      }
      return true;
    });

    if (category === 'MARKETING' && allowed.length) {
      const agreed = new Set(await this.usersService.findMarketingAgreedUserIds(allowed));
      allowed = allowed.filter((userId) => agreed.has(userId));
    }
    return allowed;
  }

  private toShelterSetting(
    shelter: ShelterSummaryRecord,
    values: ShelterSettingValues,
  ): ShelterNotificationSettingResponseDto {
    return {
      shelterId: shelter.id,
      shelterName: shelter.name,
      shelterProfileImageUrl: this.mediaService.urlFor(shelter.profileImage),
      message: values.message,
      live: values.live,
      post: values.post,
      adoption: values.adoption,
    };
  }
}
