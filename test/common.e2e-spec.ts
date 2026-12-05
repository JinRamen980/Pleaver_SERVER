import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppException } from '../src/common/exceptions/app.exception.js';
import { ErrorCode } from '../src/common/exceptions/error-code.js';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter.js';
import { envSchema } from '../src/config/env.validation.js';
import { OAuthNonceStore } from '../src/infra/oauth/oauth-nonce.store.js';
import { ObjectStorage } from '../src/infra/storage/object-storage.js';
import { AuthMailService } from '../src/modules/auth/auth-mail.service.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { AuthRepository } from '../src/modules/auth/auth.repository.js';
import { LoginAttemptLimiter } from '../src/modules/auth/login-attempt.limiter.js';
import { DevicesModule } from '../src/modules/devices/devices.module.js';
import { DevicesRepository } from '../src/modules/devices/devices.repository.js';
import { InquiriesModule } from '../src/modules/inquiries/inquiries.module.js';
import { InquiriesRepository } from '../src/modules/inquiries/inquiries.repository.js';
import { MediaModule } from '../src/modules/media/media.module.js';
import { MediaRepository } from '../src/modules/media/media.repository.js';
import { UsersRepository } from '../src/modules/users/users.repository.js';
import { type UserAuthState, UsersService } from '../src/modules/users/users.service.js';
import { InMemoryOAuthNonceStore } from './support/in-memory-auth.js';

const MB = 1024 * 1024;

const userState = (overrides: Partial<UserAuthState> = {}): UserAuthState => ({
  id: 'usr_1',
  role: 'DONOR',
  onboarded: true,
  active: true,
  suspended: false,
  withdrawalPending: false,
  sessionActive: true,
  ...overrides,
});

/** 공통 API: 미디어 업로드 URL · 푸시 토큰 · 1:1 문의 (DB · S3 없이 실행) */
describe('공통 API (e2e)', () => {
  let app: INestApplication<App>;
  let auth: string;
  const usersService = { getAuthState: vi.fn() };
  const mediaRepository = { create: vi.fn(), findOwned: vi.fn(), markAttached: vi.fn() };
  const devicesRepository = { upsert: vi.fn() };
  const inquiriesRepository = { create: vi.fn(), findByUser: vi.fn() };
  const storage = {
    isConfigured: () => true,
    createUploadUrl: vi.fn(),
    createDownloadUrl: vi.fn(),
    publicUrl: (key: string) => `https://cdn.example.com/${key}`,
  };

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validationSchema: envSchema }),
        AuthModule,
        MediaModule,
        DevicesModule,
        InquiriesModule,
      ],
    })
      .overrideProvider(UsersService)
      .useValue(usersService)
      .overrideProvider(UsersRepository)
      .useValue({})
      .overrideProvider(AuthRepository)
      .useValue({})
      .overrideProvider(LoginAttemptLimiter)
      .useValue({})
      .overrideProvider(AuthMailService)
      .useValue({})
      .overrideProvider(MediaRepository)
      .useValue(mediaRepository)
      .overrideProvider(ObjectStorage)
      .useValue(storage)
      .overrideProvider(DevicesRepository)
      .useValue(devicesRepository)
      .overrideProvider(InquiriesRepository)
      .useValue(inquiriesRepository)
      .overrideProvider(OAuthNonceStore)
      .useValue(new InMemoryOAuthNonceStore())
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: () => new AppException(ErrorCode.INVALID_INPUT),
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    const token = await app
      .get(JwtService)
      .signAsync({ sub: 'usr_1', role: 'DONOR', sid: 'ses_1' });
    auth = `Bearer ${token}`;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.resetAllMocks();
    usersService.getAuthState.mockResolvedValue(userState());
    storage.createUploadUrl.mockResolvedValue('https://s3.example.com/presigned');
  });

  describe('POST /media/upload-url', () => {
    const body = { purpose: 'MESSAGE', type: 'IMAGE', contentType: 'image/jpeg', size: 2 * MB };

    it('업로드 URL과 mediaId를 발급한다', async () => {
      const res = await http().post('/media/upload-url').set('Authorization', auth).send(body);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        mediaId: expect.stringMatching(/^med_/),
        uploadUrl: 'https://s3.example.com/presigned',
        expiresIn: 600,
        expiresAt: expect.any(String),
      });
      expect(mediaRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: 'usr_1', purpose: 'MESSAGE', type: 'IMAGE' }),
      );
    });

    it('크기 초과는 400 FILE_TOO_LARGE, 허용하지 않는 형식은 400 UNSUPPORTED_TYPE', async () => {
      const tooLarge = await http()
        .post('/media/upload-url')
        .set('Authorization', auth)
        .send({ ...body, size: 21 * MB });
      expect(tooLarge.status).toBe(400);
      expect(tooLarge.body.code).toBe('FILE_TOO_LARGE');

      const unsupported = await http()
        .post('/media/upload-url')
        .set('Authorization', auth)
        .send({ ...body, contentType: 'application/zip' });
      expect(unsupported.status).toBe(400);
      expect(unsupported.body.code).toBe('UNSUPPORTED_TYPE');
    });

    it('정해지지 않은 용도면 400 INVALID_INPUT', async () => {
      const res = await http()
        .post('/media/upload-url')
        .set('Authorization', auth)
        .send({ ...body, purpose: 'AVATAR' });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INVALID_INPUT');
    });
  });

  describe('PUT /devices/me', () => {
    const body = {
      deviceId: 'web-1',
      platform: 'WEB',
      pushToken: 'fcm-token',
      appVersion: '1.0.0',
    };

    it('토큰의 세션과 함께 기기를 등록하고 204', async () => {
      devicesRepository.upsert.mockResolvedValue('dev_1');
      await http().put('/devices/me').set('Authorization', auth).send(body).expect(204);
      expect(devicesRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'usr_1',
          sessionId: 'ses_1',
          clientDeviceId: 'web-1',
          platform: 'WEB',
          language: 'ko',
        }),
      );
    });

    it('가입 정보 입력 전에도 등록할 수 있다', async () => {
      usersService.getAuthState.mockResolvedValue(userState({ onboarded: false }));
      devicesRepository.upsert.mockResolvedValue('dev_1');
      await http().put('/devices/me').set('Authorization', auth).send(body).expect(204);
    });

    it('플랫폼이 잘못됐거나 language가 null이면 400', async () => {
      await http()
        .put('/devices/me')
        .set('Authorization', auth)
        .send({ ...body, platform: 'WINDOWS' })
        .expect(400);
      await http()
        .put('/devices/me')
        .set('Authorization', auth)
        .send({ ...body, language: null })
        .expect(400);
      expect(devicesRepository.upsert).not.toHaveBeenCalled();
    });
  });

  describe('1:1 문의', () => {
    const row = {
      id: 'inq_1',
      category: 'PAYMENT',
      title: '결제 문의',
      body: '영수증이 안 보여요',
      status: 'OPEN',
      answer: null,
      answeredAt: null,
      createdAt: new Date('2026-12-05T03:00:00Z'),
    };

    it('POST /inquiries는 앞뒤 공백을 지워 저장하고 201', async () => {
      inquiriesRepository.create.mockResolvedValue(row);
      const res = await http()
        .post('/inquiries')
        .set('Authorization', auth)
        .send({ category: ' PAYMENT ', title: ' 결제 문의 ', body: '영수증이 안 보여요' })
        .expect(201);
      expect(res.body).toMatchObject({ id: 'inq_1', status: 'OPEN' });
      expect(inquiriesRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'usr_1', category: 'PAYMENT', title: '결제 문의' }),
      );
    });

    it('공백뿐인 제목이면 400', async () => {
      await http()
        .post('/inquiries')
        .set('Authorization', auth)
        .send({ category: 'ETC', title: '   ', body: '내용' })
        .expect(400);
    });

    it('GET /inquiries/me는 커서 페이지로 돌려준다', async () => {
      inquiriesRepository.findByUser.mockResolvedValue([row]);
      const res = await http().get('/inquiries/me?limit=10').set('Authorization', auth).expect(200);
      expect(res.body).toMatchObject({
        items: [{ id: 'inq_1' }],
        nextCursor: null,
        hasNext: false,
      });
      expect(inquiriesRepository.findByUser).toHaveBeenCalledWith('usr_1', undefined, 11);
    });
  });
});
