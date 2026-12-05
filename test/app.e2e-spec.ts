import { Controller, Get, type INestApplication, UseGuards } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { CurrentUser } from '../src/common/decorators/current-user.decorator.js';
import { Roles } from '../src/common/decorators/roles.decorator.js';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter.js';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../src/common/guards/roles.guard.js';
import { requestIdMiddleware } from '../src/common/middlewares/request-id.middleware.js';
import type { AuthUser } from '../src/common/types/auth-user.js';
import { envSchema } from '../src/config/env.validation.js';
import { AllowWithoutOnboarding } from '../src/common/decorators/allow-without-onboarding.decorator.js';
import { AuthMailService } from '../src/modules/auth/auth-mail.service.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { AuthRepository } from '../src/modules/auth/auth.repository.js';
import { OAuthNonceStore } from '../src/infra/oauth/oauth-nonce.store.js';
import { LoginAttemptLimiter } from '../src/modules/auth/login-attempt.limiter.js';
import { DevicesRepository } from '../src/modules/devices/devices.repository.js';
import { MediaRepository } from '../src/modules/media/media.repository.js';
import { UsersRepository } from '../src/modules/users/users.repository.js';
import { type UserAuthState, UsersService } from '../src/modules/users/users.service.js';

@Controller('test')
class TestController {
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  @Get('onboarding')
  @UseGuards(JwtAuthGuard)
  @AllowWithoutOnboarding()
  onboarding(): { ok: true } {
    return { ok: true };
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['ADMIN'])
  admin(): { ok: true } {
    return { ok: true };
  }
}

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

/** 인증 가드 · 역할 · 에러 응답 형식 (DB·Redis 없이 실행) */
describe('인증 · 에러 응답 (e2e)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  const usersService = { getAuthState: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validationSchema: envSchema }),
        AuthModule,
      ],
      controllers: [TestController],
    })
      .overrideProvider(UsersService)
      .useValue(usersService)
      .overrideProvider(UsersRepository)
      .useValue({})
      .overrideProvider(AuthRepository)
      .useValue({})
      .overrideProvider(DevicesRepository)
      .useValue({})
      .overrideProvider(MediaRepository)
      .useValue({})
      .overrideProvider(LoginAttemptLimiter)
      .useValue({})
      .overrideProvider(AuthMailService)
      .useValue({})
      .overrideProvider(OAuthNonceStore)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    app.use(requestIdMiddleware);
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    usersService.getAuthState.mockResolvedValue(userState());
  });

  it('토큰이 없으면 401 UNAUTHORIZED', async () => {
    const res = await request(app.getHttpServer()).get('/test/me').expect(401);
    expect(res.body).toEqual({ code: 'UNAUTHORIZED', message: expect.any(String) });
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('만료된 토큰이면 401 TOKEN_EXPIRED', async () => {
    const token = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR' }, { expiresIn: -10 });
    const res = await request(app.getHttpServer())
      .get('/test/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
  });

  it('유효한 토큰이면 @CurrentUser()로 사용자를 꺼낸다', async () => {
    const token = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR', sid: 'ses_1' });
    const res = await request(app.getHttpServer())
      .get('/test/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toEqual({ id: 'usr_1', role: 'DONOR', sessionId: 'ses_1' });
    expect(usersService.getAuthState).toHaveBeenCalledWith('usr_1', expect.any(Date), 'ses_1');
  });

  it('세션이 폐기됐거나 토큰에 세션이 없으면 401 UNAUTHORIZED', async () => {
    usersService.getAuthState.mockResolvedValue(userState({ sessionActive: false }));
    const revoked = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR', sid: 'ses_1' });
    const res = await request(app.getHttpServer())
      .get('/test/me')
      .set('Authorization', `Bearer ${revoked}`)
      .expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');

    usersService.getAuthState.mockResolvedValue(userState());
    const noSession = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR' });
    await request(app.getHttpServer())
      .get('/test/me')
      .set('Authorization', `Bearer ${noSession}`)
      .expect(401);
  });

  it('역할은 토큰이 아니라 DB의 현재 값을 쓴다', async () => {
    usersService.getAuthState.mockResolvedValue(userState({ role: 'ADMIN' }));
    const token = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR', sid: 'ses_1' });
    await request(app.getHttpServer())
      .get('/test/admin')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('탈퇴(요청)한 사용자면 401 UNAUTHORIZED', async () => {
    usersService.getAuthState.mockResolvedValue(
      userState({ active: false, withdrawalPending: true }),
    );
    const token = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR', sid: 'ses_1' });
    const res = await request(app.getHttpServer())
      .get('/test/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('정지된 사용자면 403 ACCOUNT_SUSPENDED', async () => {
    usersService.getAuthState.mockResolvedValue(userState({ suspended: true }));
    const token = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR', sid: 'ses_1' });
    const res = await request(app.getHttpServer())
      .get('/test/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    expect(res.body.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('가입 정보 입력 전이면 403 ONBOARDING_REQUIRED, 허용한 API는 통과', async () => {
    usersService.getAuthState.mockResolvedValue(userState({ onboarded: false }));
    const token = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR', sid: 'ses_1' });
    const res = await request(app.getHttpServer())
      .get('/test/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    expect(res.body.code).toBe('ONBOARDING_REQUIRED');
    await request(app.getHttpServer())
      .get('/test/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('역할이 맞지 않으면 403 FORBIDDEN', async () => {
    const token = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR', sid: 'ses_1' });
    const res = await request(app.getHttpServer())
      .get('/test/admin')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('없는 경로는 404 NOT_FOUND', async () => {
    const res = await request(app.getHttpServer()).get('/nope').expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});
