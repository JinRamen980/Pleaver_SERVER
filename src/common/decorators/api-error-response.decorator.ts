import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ErrorResponseDto } from '../dto/error-response.dto.js';
import type { ErrorDefinition } from '../exceptions/error-code.js';

/**
 * API가 던질 수 있는 에러 코드를 Swagger에 문서화한다. 상태 코드별로 묶어 예시를 보여준다.
 * 같은 상태 코드를 여러 번 호출하면(클래스 + 메서드 등) 뒤의 것이 덮어쓰므로, 메서드 하나에 모아서 한 번만 호출한다.
 * 사용: @ApiErrorResponse(ErrorCode.UNAUTHORIZED, ErrorCode.SHELTER_NOT_FOUND)
 */
export const ApiErrorResponse = (...errors: ErrorDefinition[]) => {
  const byStatus = new Map<number, ErrorDefinition[]>();
  for (const error of errors) {
    byStatus.set(error.status, [...(byStatus.get(error.status) ?? []), error]);
  }

  return applyDecorators(
    ...[...byStatus].map(([status, defs]) =>
      ApiResponse({
        status,
        description: defs.map((def) => def.code).join(', '),
        type: ErrorResponseDto,
        examples: Object.fromEntries(
          defs.map((def) => [
            def.code,
            { summary: def.message, value: { code: def.code, message: def.message } },
          ]),
        ),
      }),
    ),
  );
};
