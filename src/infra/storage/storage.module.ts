import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { ObjectStorage } from './object-storage.js';
import { S3ObjectStorage } from './s3-object-storage.js';

/**
 * 파일 스토리지 (S3 + CloudFront). `constructor(storage: ObjectStorage)`
 * AWS_S3_BUCKET이 없으면 업로드 URL 발급이 503 STORAGE_UNAVAILABLE로 실패한다.
 */
@Module({
  providers: [
    {
      provide: ObjectStorage,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ObjectStorage => {
        const bucket = config.get('AWS_S3_BUCKET', { infer: true });
        if (!bucket && config.get('NODE_ENV', { infer: true }) === 'production') {
          new Logger(StorageModule.name).warn('AWS_S3_BUCKET이 없어 파일을 업로드할 수 없습니다.');
        }
        return new S3ObjectStorage({
          region: config.get('AWS_REGION', { infer: true }),
          bucket,
          cdnDomain: config.get('AWS_CLOUDFRONT_DOMAIN', { infer: true }),
        });
      },
    },
  ],
  exports: [ObjectStorage],
})
export class StorageModule {}
