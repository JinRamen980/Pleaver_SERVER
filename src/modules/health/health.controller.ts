import { Controller, Get, HttpCode, HttpStatus, Res } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { HealthResponseDto } from './dto/health-response.dto.js';
import { ReadinessResponseDto } from './dto/readiness-response.dto.js';
import { HealthService } from './health.service.js';

/** 로드밸런서 헬스 체크용. 전역 prefix(/v1)에서 제외된다. */
@ApiTags('health')
@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /** 프로세스가 살아 있는지 (DB를 건드리지 않음) */
  @Get('health')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: HealthResponseDto })
  health(): HealthResponseDto {
    return { status: 'ok' };
  }

  /** 요청을 처리할 수 있는지 (DB · Redis 연결 확인) */
  @Get('ready')
  @ApiOkResponse({ type: ReadinessResponseDto, description: 'DB · Redis 모두 정상' })
  @ApiServiceUnavailableResponse({
    type: ReadinessResponseDto,
    description: 'DB 또는 Redis 연결 실패',
  })
  async ready(@Res({ passthrough: true }) res: Response): Promise<ReadinessResponseDto> {
    const result = await this.healthService.checkReadiness();
    res.status(result.ok ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
