import { Controller, Get, type INestApplication, Query } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ApiCursorPageResponse } from '../src/common/decorators/api-cursor-page-response.decorator.js';
import { ApiErrorResponse } from '../src/common/decorators/api-error-response.decorator.js';
import {
  CursorPaginationQueryDto,
  type CursorPage,
} from '../src/common/dto/cursor-pagination.dto.js';
import { ErrorCode } from '../src/common/exceptions/error-code.js';
import { setupSwagger } from '../src/config/swagger.js';
import { HealthController } from '../src/modules/health/health.controller.js';
import { HealthService } from '../src/modules/health/health.service.js';

class ItemResponseDto {
  id: string;
}

@Controller('items')
class ItemsController {
  @Get()
  @ApiCursorPageResponse(ItemResponseDto)
  @ApiErrorResponse(ErrorCode.UNAUTHORIZED, ErrorCode.TOKEN_EXPIRED, ErrorCode.FORBIDDEN)
  list(@Query() _query: CursorPaginationQueryDto): CursorPage<ItemResponseDto> {
    return { items: [], nextCursor: null, hasNext: false };
  }
}

/** Swagger 문서 (DB·Redis 없이 실행) */
describe('Swagger 문서 (e2e)', () => {
  let app: INestApplication<App>;
  // 생성된 OpenAPI JSON을 깊게 탐색하므로 any로 둔다.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let document: any;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController, ItemsController],
      providers: [{ provide: HealthService, useValue: {} }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1', { exclude: ['health', 'ready'] });
    setupSwagger(app);
    await app.init();

    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
    document = res.body;
  });

  afterAll(async () => {
    await app.close();
  });

  it('/docs 에서 Swagger UI를 연다 (전역 prefix 밖)', async () => {
    await request(app.getHttpServer()).get('/docs').expect(200);
  });

  it('제목과 Bearer 인증이 설정된다', () => {
    expect(document.info.title).toBe('보글보글 API');
    expect(document.components.securitySchemes.bearer).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
  });

  it('헬스 체크는 prefix 없이, 나머지는 /v1 아래로 문서화된다', () => {
    expect(Object.keys(document.paths)).toEqual(
      expect.arrayContaining(['/health', '/ready', '/v1/items']),
    );
    expect(document.paths['/ready'].get.responses).toHaveProperty('503');
  });

  it('커서 페이지 응답은 items · nextCursor · hasNext 스키마를 가진다', () => {
    const schema =
      document.paths['/v1/items'].get.responses['200'].content['application/json'].schema;
    expect(schema.required).toEqual(['items', 'nextCursor', 'hasNext']);
    expect(schema.properties.items.items.$ref).toBe('#/components/schemas/ItemResponseDto');
    expect(schema.properties.nextCursor.nullable).toBe(true);
  });

  it('limit 쿼리는 선택 항목이다', () => {
    const params = document.paths['/v1/items'].get.parameters as {
      name: string;
      required: boolean;
    }[];
    expect(params.find((p) => p.name === 'limit')).toMatchObject({ required: false });
  });

  it('에러 응답은 상태 코드별로 { code, message } 예시를 가진다', () => {
    const responses = document.paths['/v1/items'].get.responses;
    const unauthorized = responses['401'].content['application/json'];
    expect(unauthorized.schema.$ref).toBe('#/components/schemas/ErrorResponseDto');
    expect(Object.keys(unauthorized.examples)).toEqual(['UNAUTHORIZED', 'TOKEN_EXPIRED']);
    expect(unauthorized.examples.TOKEN_EXPIRED.value).toEqual({
      code: 'TOKEN_EXPIRED',
      message: ErrorCode.TOKEN_EXPIRED.message,
    });
    expect(responses['403'].content['application/json'].examples).toHaveProperty('FORBIDDEN');
  });
});
