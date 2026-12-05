import { Test } from '@nestjs/testing';
import { InquiriesRepository } from './inquiries.repository.js';
import { InquiriesService } from './inquiries.service.js';

const NOW = new Date('2026-12-05T03:00:00Z');

const row = (id: string) => ({
  id,
  category: 'PAYMENT',
  title: '결제 문의',
  body: '영수증이 안 보여요',
  status: 'OPEN',
  answer: null,
  answeredAt: null,
  createdAt: NOW,
});

describe('InquiriesService', () => {
  let service: InquiriesService;
  const repo = { create: vi.fn(), findByUser: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [InquiriesService, { provide: InquiriesRepository, useValue: repo }],
    }).compile();
    service = moduleRef.get(InquiriesService);
  });

  it('작성자는 로그인한 사용자로 저장한다', async () => {
    repo.create.mockResolvedValue(row('inq_1'));
    const result = await service.create('usr_1', {
      category: 'PAYMENT',
      title: '결제 문의',
      body: '영수증이 안 보여요',
    });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ id: expect.stringMatching(/^inq_/), userId: 'usr_1' }),
    );
    expect(result).toMatchObject({ id: 'inq_1', status: 'OPEN', answer: null });
  });

  it('limit+1개를 조회해 다음 페이지 여부와 커서를 정한다', async () => {
    repo.findByUser.mockResolvedValue([row('inq_3'), row('inq_2'), row('inq_1')]);
    const page = await service.findMine('usr_1', { cursor: 'inq_9', limit: 2 });
    expect(repo.findByUser).toHaveBeenCalledWith('usr_1', 'inq_9', 3);
    expect(page.items.map((item) => item.id)).toEqual(['inq_3', 'inq_2']);
    expect(page).toMatchObject({ nextCursor: 'inq_2', hasNext: true });
  });

  it('마지막 페이지면 nextCursor는 null', async () => {
    repo.findByUser.mockResolvedValue([row('inq_1')]);
    const page = await service.findMine('usr_1', { limit: 20 });
    expect(page).toMatchObject({ nextCursor: null, hasNext: false });
  });
});
