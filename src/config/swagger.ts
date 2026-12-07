import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';

/** Swagger UI 경로. 전역 prefix(/v1)와 무관하게 `/docs`, JSON은 `/docs-json`. */
export const SWAGGER_PATH = 'docs';

/**
 * Swagger UI · OpenAPI JSON을 연다. 운영 환경(NODE_ENV=production)에서는 호출하지 않는다.
 * DTO 스키마는 Nest CLI swagger 플러그인이 class-validator 데코레이터 · JSDoc 주석에서 만든다.
 */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('보글보글 API')
    .setDescription('유기동물 보호소 후원 플랫폼 API. 에러 응답은 `{ code, message }` 형식입니다.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  SwaggerModule.setup(
    SWAGGER_PATH,
    app,
    () => SwaggerModule.createDocument(app, config, { extraModels: [ErrorResponseDto] }),
    {
      jsonDocumentUrl: `${SWAGGER_PATH}-json`,
      swaggerOptions: { persistAuthorization: true },
    },
  );
}
