import { ApiProperty } from '@nestjs/swagger';
import type { ErrorResponseBody } from '../exceptions/app.exception.js';

/** 에러 응답 `{ code, message }` (Swagger 문서용). 실제 변환은 AllExceptionsFilter가 한다. */
export class ErrorResponseDto implements ErrorResponseBody {
  @ApiProperty({ description: '에러 코드 (ErrorCode)', example: 'NOT_FOUND' })
  code: string;

  @ApiProperty({ description: '사용자에게 보여줄 메시지', example: '대상을 찾을 수 없습니다.' })
  message: string;
}
