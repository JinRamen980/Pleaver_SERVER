import { Controller, Get, HttpCode, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { HealthService, type ReadinessResult } from './health.service.js';

/** 로드밸런서 헬스 체크용. 전역 prefix(/v1)에서 제외된다. */
@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /** 프로세스가 살아 있는지 (DB를 건드리지 않음) */
  @Get('health')
  @HttpCode(HttpStatus.OK)
  health(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** 요청을 처리할 수 있는지 (DB · Redis 연결 확인) */
  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response): Promise<ReadinessResult> {
    const result = await this.healthService.checkReadiness();
    res.status(result.ok ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
