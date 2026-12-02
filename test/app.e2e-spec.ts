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
import { AuthModule } from '../src/modules/auth/auth.module.js';

@Controller('test')
class TestController {
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['ADMIN'])
  admin(): { ok: true } {
    return { ok: true };
  }
}

/** 인증 가드 · 역할 · 에러 응답 형식 (DB·Redis 없이 실행) */
describe('인증 · 에러 응답 (e2e)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validationSchema: envSchema }),
        AuthModule,
      ],
      controllers: [TestController],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(requestIdMiddleware);
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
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
    const token = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR' });
    const res = await request(app.getHttpServer())
      .get('/test/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toEqual({ id: 'usr_1', role: 'DONOR' });
  });

  it('역할이 맞지 않으면 403 FORBIDDEN', async () => {
    const token = await jwt.signAsync({ sub: 'usr_1', role: 'DONOR' });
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
