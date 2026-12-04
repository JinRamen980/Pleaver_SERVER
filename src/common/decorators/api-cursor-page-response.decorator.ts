import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiOkResponse, getSchemaPath } from '@nestjs/swagger';

/**
 * 커서 페이지 응답(`CursorPage<T>`)을 Swagger에 문서화한다.
 * 사용: @ApiCursorPageResponse(ShelterResponseDto)
 */
export const ApiCursorPageResponse = (model: Type<unknown>, description?: string) =>
  applyDecorators(
    ApiExtraModels(model),
    ApiOkResponse({
      description,
      schema: {
        type: 'object',
        required: ['items', 'nextCursor', 'hasNext'],
        properties: {
          items: { type: 'array', items: { $ref: getSchemaPath(model) } },
          nextCursor: {
            type: 'string',
            nullable: true,
            description: '다음 페이지 요청 시 ?cursor= 로 전달. 마지막 페이지면 null',
          },
          hasNext: { type: 'boolean', description: '다음 페이지 존재 여부' },
        },
      },
    }),
  );
