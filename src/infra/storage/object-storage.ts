export interface UploadUrlRequest {
  /** 스토리지 객체 키 */
  key: string;
  /** 업로드할 때 보내야 하는 Content-Type (서명에 포함) */
  contentType: string;
  /** 업로드할 때 보내야 하는 Content-Length (서명에 포함, 바이트) */
  contentLength: number;
  /** URL 유효 시간 (초) */
  expiresIn: number;
}

/**
 * 파일 스토리지 인터페이스. 서비스는 이 추상 클래스에만 의존한다 (구현: S3).
 * 사용: constructor(private readonly storage: ObjectStorage) {}
 */
export abstract class ObjectStorage {
  /** 업로드가 가능한지 (버킷 설정 여부) */
  abstract isConfigured(): boolean;

  /** 클라이언트가 직접 PUT 할 Presigned URL */
  abstract createUploadUrl(request: UploadUrlRequest): Promise<string>;

  /** 비공개 객체(입점 증빙 서류 등)를 잠시 열람할 Presigned GET URL */
  abstract createDownloadUrl(key: string, expiresIn: number): Promise<string>;

  /** 공개 객체 URL (CDN 도메인이 있으면 CDN, 없으면 S3). 스토리지 미설정이면 null */
  abstract publicUrl(key: string): string | null;
}
