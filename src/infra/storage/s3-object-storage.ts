import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { ObjectStorage, type UploadUrlRequest } from './object-storage.js';

export interface S3StorageOptions {
  region: string;
  bucket?: string;
  /** CloudFront 도메인 (https:// 유무 상관없음) */
  cdnDomain?: string;
}

/** 서명에 넣어 업로드 형식·크기를 발급 때 값으로 고정한다 */
const SIGNED_UPLOAD_HEADERS = new Set(['content-type', 'content-length']);

/**
 * AWS S3 구현. 자격 증명은 SDK 기본 체인(EC2 IAM 역할, AWS_ACCESS_KEY_ID 등)을 쓴다.
 * 버킷이 없으면 URL 발급 시 503 STORAGE_UNAVAILABLE.
 */
export class S3ObjectStorage extends ObjectStorage {
  private readonly client: S3Client;
  private readonly baseUrl: string | null;

  constructor(private readonly options: S3StorageOptions) {
    super();
    this.client = new S3Client({ region: options.region });
    this.baseUrl = S3ObjectStorage.toBaseUrl(options);
  }

  isConfigured(): boolean {
    return !!this.options.bucket;
  }

  createUploadUrl(request: UploadUrlRequest): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.requireBucket(),
      Key: request.key,
      ContentType: request.contentType,
      ContentLength: request.contentLength,
    });
    return getSignedUrl(this.client, command, {
      expiresIn: request.expiresIn,
      signableHeaders: SIGNED_UPLOAD_HEADERS,
    });
  }

  createDownloadUrl(key: string, expiresIn: number): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.requireBucket(), Key: key });
    return getSignedUrl(this.client, command, { expiresIn });
  }

  publicUrl(key: string): string | null {
    return this.baseUrl ? `${this.baseUrl}/${key}` : null;
  }

  private requireBucket(): string {
    if (!this.options.bucket) throw new AppException(ErrorCode.STORAGE_UNAVAILABLE);
    return this.options.bucket;
  }

  private static toBaseUrl({ region, bucket, cdnDomain }: S3StorageOptions): string | null {
    if (cdnDomain) {
      return `https://${cdnDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
    }
    return bucket ? `https://${bucket}.s3.${region}.amazonaws.com` : null;
  }
}
