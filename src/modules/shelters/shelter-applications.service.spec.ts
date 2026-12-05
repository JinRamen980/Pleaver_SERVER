import { Test } from '@nestjs/testing';
import { Prisma } from '../../generated/prisma/client.js';
import { DataCipher } from '../../infra/crypto/data-cipher.js';
import { MediaService } from '../media/media.service.js';
import { UsersService } from '../users/users.service.js';
import type { CreateShelterApplicationDto } from './dto/create-shelter-application.dto.js';
import { ShelterNotifier } from './shelter-notifier.js';
import { ShelterApplicationsRepository } from './shelter-applications.repository.js';
import { parseRegion, ShelterApplicationsService } from './shelter-applications.service.js';
import { SheltersRepository } from './shelters.repository.js';

const NOW = new Date('2026-12-05T03:00:00Z');

const applyDto = (
  overrides: Partial<CreateShelterApplicationDto> = {},
): CreateShelterApplicationDto => ({
  name: '행복한 보호소',
  representative: '홍길동',
  address: '광주광역시 광산구 송정로 1',
  contact: '062-000-0000',
  operationType: 'PRIVATE',
  identityVerificationId: 'iv_1',
  documents: [{ type: 'BUSINESS_REGISTRATION', mediaId: 'med_doc' }],
  settlementAccount: { bankCode: '004', accountNumber: '12345678901', holderName: '홍길동' },
  ...overrides,
});

const approvalRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'app_1',
  userId: 'usr_1',
  status: 'REVIEWING',
  name: '행복한 보호소',
  representative: '홍길동',
  address: '광주광역시 광산구 송정로 1',
  contact: '062-000-0000',
  operationType: 'PRIVATE',
  intro: null,
  profileImageId: null,
  foundedAt: null,
  businessNumber: null,
  bankCode: '004',
  accountNumberEncrypted: 'enc',
  accountLast4: '8901',
  accountHolderName: '홍길동',
  ...overrides,
});

describe('ShelterApplicationsService', () => {
  let service: ShelterApplicationsService;
  const repo = {
    create: vi.fn(),
    findLatestByUser: vi.fn(),
    findStatusForUser: vi.fn(),
    resubmit: vi.fn(),
    findForApproval: vi.fn(),
    applyDecision: vi.fn(),
    approve: vi.fn(),
  };
  const sheltersRepo = { findSummaryByOwner: vi.fn() };
  const usersService = { isIdentityVerified: vi.fn() };
  const mediaService = { getOwnedMedia: vi.fn(), attach: vi.fn() };
  const cipher = { encrypt: vi.fn((value: string) => `enc(${value})`) };
  const notifier = { applicationReviewed: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    sheltersRepo.findSummaryByOwner.mockResolvedValue(null);
    usersService.isIdentityVerified.mockResolvedValue(true);
    const moduleRef = await Test.createTestingModule({
      providers: [
        ShelterApplicationsService,
        { provide: ShelterApplicationsRepository, useValue: repo },
        { provide: SheltersRepository, useValue: sheltersRepo },
        { provide: UsersService, useValue: usersService },
        { provide: MediaService, useValue: mediaService },
        { provide: DataCipher, useValue: cipher },
        { provide: ShelterNotifier, useValue: notifier },
      ],
    }).compile();
    service = moduleRef.get(ShelterApplicationsService);
  });

  describe('apply', () => {
    it('계좌번호는 암호화하고 끝 4자리만 평문으로 저장한다', async () => {
      repo.create.mockResolvedValue({ id: 'app_1', status: 'PENDING' });
      const result = await service.apply('usr_1', applyDto(), NOW);
      expect(result).toEqual({ applicationId: 'app_1', status: 'PENDING' });
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'usr_1',
          accountNumberEncrypted: 'enc(12345678901)',
          accountLast4: '8901',
          submittedAt: NOW,
        }),
      );
      expect(mediaService.attach).toHaveBeenCalledWith(['med_doc'], NOW);
    });

    it('이미 보호소가 있으면 409 ALREADY_SHELTER', async () => {
      sheltersRepo.findSummaryByOwner.mockResolvedValue({ id: 'shl_1' });
      await expect(service.apply('usr_1', applyDto())).rejects.toMatchObject({
        error: { code: 'ALREADY_SHELTER' },
      });
    });

    it('기관 증빙 서류가 없으면 400 DOCUMENT_REQUIRED', async () => {
      const dto = applyDto({ documents: [{ type: 'BANKBOOK', mediaId: 'med_bank' }] });
      await expect(service.apply('usr_1', dto)).rejects.toMatchObject({
        error: { code: 'DOCUMENT_REQUIRED' },
      });
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('같은 파일을 두 번 첨부하면 400 INVALID_INPUT', async () => {
      const dto = applyDto({
        documents: [
          { type: 'BUSINESS_REGISTRATION', mediaId: 'med_doc' },
          { type: 'BANKBOOK', mediaId: 'med_doc' },
        ],
      });
      await expect(service.apply('usr_1', dto)).rejects.toMatchObject({
        error: { code: 'INVALID_INPUT' },
      });
    });

    it('본인인증이 확인되지 않으면 403 IDENTITY_NOT_VERIFIED', async () => {
      usersService.isIdentityVerified.mockResolvedValue(false);
      await expect(service.apply('usr_1', applyDto())).rejects.toMatchObject({
        error: { code: 'IDENTITY_NOT_VERIFIED' },
      });
    });

    it('진행 중인 신청이 있으면 409 APPLICATION_IN_PROGRESS', async () => {
      repo.create.mockResolvedValue(null);
      await expect(service.apply('usr_1', applyDto())).rejects.toMatchObject({
        error: { code: 'APPLICATION_IN_PROGRESS' },
      });
    });
  });

  describe('resubmit', () => {
    it('보완 요청 상태가 아니면 409 NOT_EDITABLE', async () => {
      repo.findStatusForUser.mockResolvedValue({ id: 'app_1', status: 'REVIEWING' });
      await expect(service.resubmit('usr_1', 'app_1', { name: '새 이름' })).rejects.toMatchObject({
        error: { code: 'NOT_EDITABLE' },
      });
    });

    it('다른 사람의 신청이면 404 APPLICATION_NOT_FOUND', async () => {
      repo.findStatusForUser.mockResolvedValue(null);
      await expect(service.resubmit('usr_2', 'app_1', {})).rejects.toMatchObject({
        error: { code: 'APPLICATION_NOT_FOUND' },
      });
    });

    it('보낸 필드만 바꾸고 PENDING으로 되돌린다', async () => {
      repo.findStatusForUser.mockResolvedValue({ id: 'app_1', status: 'NEEDS_REVISION' });
      repo.resubmit.mockResolvedValue(true);
      const result = await service.resubmit('usr_1', 'app_1', { name: '새 이름' }, NOW);
      expect(result).toEqual({ applicationId: 'app_1', status: 'PENDING' });
      expect(repo.resubmit).toHaveBeenCalledWith('app_1', { name: '새 이름' }, undefined, NOW);
    });
  });

  describe('review', () => {
    it('반려 사유가 없으면 400 REASON_REQUIRED', async () => {
      repo.findForApproval.mockResolvedValue(approvalRow());
      await expect(service.review('adm_1', 'app_1', { decision: 'REJECT' })).rejects.toMatchObject({
        error: { code: 'REASON_REQUIRED' },
      });
    });

    it('보완 요청은 사유나 항목 중 하나가 있어야 한다', async () => {
      repo.findForApproval.mockResolvedValue(approvalRow());
      await expect(
        service.review('adm_1', 'app_1', { decision: 'REQUEST_REVISION' }),
      ).rejects.toMatchObject({ error: { code: 'REASON_REQUIRED' } });

      repo.applyDecision.mockResolvedValue(true);
      await service.review(
        'adm_1',
        'app_1',
        { decision: 'REQUEST_REVISION', items: [{ documentType: 'BANKBOOK', comment: '흐림' }] },
        NOW,
      );
      expect(repo.applyDecision).toHaveBeenCalledWith(
        'app_1',
        ['PENDING', 'REVIEWING', 'SITE_CHECK'],
        expect.objectContaining({ status: 'NEEDS_REVISION', revisionRequestedAt: NOW }),
        [expect.objectContaining({ documentType: 'BANKBOOK', comment: '흐림' })],
      );
    });

    it('현재 상태에서 할 수 없는 처리면 409 INVALID_APPLICATION_STATUS', async () => {
      repo.findForApproval.mockResolvedValue(approvalRow({ status: 'APPROVED' }));
      await expect(
        service.review('adm_1', 'app_1', { decision: 'START_REVIEW' }),
      ).rejects.toMatchObject({ error: { code: 'INVALID_APPLICATION_STATUS' } });
      expect(notifier.applicationReviewed).not.toHaveBeenCalled();
    });

    it('승인하면 신청 주소로 지역을 채운 인증 보호소와 정산 계좌를 만든다', async () => {
      repo.findForApproval.mockResolvedValue(approvalRow());
      repo.approve.mockResolvedValue(true);
      const result = await service.review('adm_1', 'app_1', { decision: 'APPROVE' }, NOW);

      expect(result).toMatchObject({ applicationId: 'app_1', status: 'APPROVED' });
      expect(result.shelterId).toMatch(/^shl_/);
      const [, userId, , data] = repo.approve.mock.calls[0];
      expect(userId).toBe('usr_1');
      expect(data.shelter).toMatchObject({
        ownerUserId: 'usr_1',
        sido: '광주광역시',
        sigungu: '광산구',
        verified: true,
        isPublished: false,
      });
      expect(data.settlementAccount).toMatchObject({
        accountNumberEncrypted: 'enc',
        holderName: '홍길동',
        verified: true,
      });
      expect(notifier.applicationReviewed).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'app_1' }),
        'APPROVED',
        null,
        NOW,
      );
    });

    it('공개 예정 시각을 주면 그 시각에 공개되도록 만든다', async () => {
      repo.findForApproval.mockResolvedValue(approvalRow());
      repo.approve.mockResolvedValue(true);
      await service.review(
        'adm_1',
        'app_1',
        { decision: 'APPROVE', publishAt: '2026-12-10T00:00:00Z' },
        NOW,
      );
      expect(repo.approve.mock.calls[0][3].shelter).toMatchObject({
        isPublished: true,
        publishAt: new Date('2026-12-10T00:00:00Z'),
      });
    });

    it('승인 중 보호소 유니크 위반이면 409 ALREADY_SHELTER', async () => {
      repo.findForApproval.mockResolvedValue(approvalRow());
      repo.approve.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('unique', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      await expect(service.review('adm_1', 'app_1', { decision: 'APPROVE' })).rejects.toMatchObject(
        { error: { code: 'ALREADY_SHELTER' } },
      );
    });
  });

  it('parseRegion: 주소 앞 두 단어를 시·도, 시·군·구로 나눈다', () => {
    expect(parseRegion(' 서울특별시  강남구 테헤란로 ')).toEqual({
      sido: '서울특별시',
      sigungu: '강남구',
    });
    expect(parseRegion('세종특별자치시')).toEqual({ sido: '세종특별자치시', sigungu: '' });
  });
});
