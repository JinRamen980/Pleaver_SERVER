import type { PrismaService } from '../../infra/prisma/prisma.service.js';
import { UsersRepository } from './users.repository.js';

describe('UsersRepository', () => {
  const prisma = {
    $transaction: vi.fn(),
    user: { update: vi.fn() },
    authSession: { updateMany: vi.fn() },
  };
  const repository = new UsersRepository(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.user.update.mockReturnValue('update-user');
    prisma.authSession.updateMany.mockReturnValue('revoke-sessions');
  });

  it('탈퇴 요청은 같은 트랜잭션에서 모든 세션을 폐기한다', async () => {
    const now = new Date('2026-12-05T03:00:00Z');
    const scheduledAt = new Date('2027-01-04T03:00:00Z');

    await repository.requestWithdrawal('usr_1', now, scheduledAt, null);

    expect(prisma.authSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'usr_1', revokedAt: null },
      data: { revokedAt: now },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(['update-user', 'revoke-sessions']);
  });
});
