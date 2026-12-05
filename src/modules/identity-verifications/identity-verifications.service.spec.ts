import { Test } from '@nestjs/testing';
import { PortOneApiError, PortOneClient } from '../../infra/portone/portone.client.js';
import { UsersService } from '../users/users.service.js';
import { IdentityVerificationsService } from './identity-verifications.service.js';

const NOW = new Date('2026-12-05T03:00:00Z');

describe('IdentityVerificationsService', () => {
  let service: IdentityVerificationsService;
  const portOne = { getIdentityVerification: vi.fn() };
  const usersService = { getIdentityVerification: vi.fn(), saveIdentityVerification: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    usersService.getIdentityVerification.mockResolvedValue(null);
    const moduleRef = await Test.createTestingModule({
      providers: [
        IdentityVerificationsService,
        { provide: PortOneClient, useValue: portOne },
        { provide: UsersService, useValue: usersService },
      ],
    }).compile();
    service = moduleRef.get(IdentityVerificationsService);
  });

  it('PortOne에서 VERIFIED면 사용자에 저장한다', async () => {
    portOne.getIdentityVerification.mockResolvedValue({ status: 'VERIFIED', id: 'iv_1' });
    const result = await service.verify('usr_1', 'iv_1', NOW);
    expect(usersService.saveIdentityVerification).toHaveBeenCalledWith('usr_1', 'iv_1', NOW);
    expect(result).toEqual({ identityVerificationId: 'iv_1', verified: true, verifiedAt: NOW });
  });

  it('이미 저장한 같은 ID면 PortOne을 다시 부르지 않는다', async () => {
    const at = new Date('2026-12-01T00:00:00Z');
    usersService.getIdentityVerification.mockResolvedValue({
      identityVerificationId: 'iv_1',
      verifiedAt: at,
    });
    const result = await service.verify('usr_1', 'iv_1', NOW);
    expect(portOne.getIdentityVerification).not.toHaveBeenCalled();
    expect(result.verifiedAt).toBe(at);
  });

  it.each(['READY', 'FAILED'])('%s 상태면 400 IDENTITY_VERIFICATION_FAILED', async (status) => {
    portOne.getIdentityVerification.mockResolvedValue({ status, id: 'iv_1' });
    await expect(service.verify('usr_1', 'iv_1', NOW)).rejects.toMatchObject({
      error: { code: 'IDENTITY_VERIFICATION_FAILED' },
    });
    expect(usersService.saveIdentityVerification).not.toHaveBeenCalled();
  });

  it('PortOne 404는 404, 401은 503으로 바꾼다', async () => {
    portOne.getIdentityVerification.mockRejectedValueOnce(
      new PortOneApiError(404, 'IDENTITY_VERIFICATION_NOT_FOUND', 'x'),
    );
    await expect(service.verify('usr_1', 'iv_1', NOW)).rejects.toMatchObject({
      error: { code: 'IDENTITY_VERIFICATION_NOT_FOUND' },
    });

    portOne.getIdentityVerification.mockRejectedValueOnce(
      new PortOneApiError(401, 'UNAUTHORIZED', 'x'),
    );
    await expect(service.verify('usr_1', 'iv_1', NOW)).rejects.toMatchObject({
      error: { code: 'PORTONE_UNAVAILABLE' },
    });
  });
});
