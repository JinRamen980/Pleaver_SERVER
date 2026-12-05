import { AppException } from '../../common/exceptions/app.exception.js';
import { S3ObjectStorage } from './s3-object-storage.js';

describe('S3ObjectStorage', () => {
  it('CDN 도메인이 있으면 CDN URL을 만든다', () => {
    const storage = new S3ObjectStorage({
      region: 'ap-northeast-2',
      bucket: 'pleaver',
      cdnDomain: 'https://cdn.example.com/',
    });
    expect(storage.publicUrl('public/profile/a.jpg')).toBe(
      'https://cdn.example.com/public/profile/a.jpg',
    );
  });

  it('CDN 도메인이 없으면 S3 URL, 버킷도 없으면 null', () => {
    expect(
      new S3ObjectStorage({ region: 'ap-northeast-2', bucket: 'pleaver' }).publicUrl('k.jpg'),
    ).toBe('https://pleaver.s3.ap-northeast-2.amazonaws.com/k.jpg');
    expect(new S3ObjectStorage({ region: 'ap-northeast-2' }).publicUrl('k.jpg')).toBeNull();
  });

  it('업로드 URL에 Content-Type·Content-Length를 서명한다', async () => {
    process.env.AWS_ACCESS_KEY_ID ??= 'test';
    process.env.AWS_SECRET_ACCESS_KEY ??= 'test';
    const storage = new S3ObjectStorage({ region: 'ap-northeast-2', bucket: 'pleaver' });
    const url = new URL(
      await storage.createUploadUrl({
        key: 'public/message/a.jpg',
        contentType: 'image/jpeg',
        contentLength: 1024,
        expiresIn: 600,
      }),
    );
    expect(url.hostname).toBe('pleaver.s3.ap-northeast-2.amazonaws.com');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
  });

  it('버킷이 없으면 STORAGE_UNAVAILABLE', () => {
    const storage = new S3ObjectStorage({ region: 'ap-northeast-2' });
    expect(() =>
      storage.createUploadUrl({
        key: 'k',
        contentType: 'image/png',
        contentLength: 1,
        expiresIn: 1,
      }),
    ).toThrow(AppException);
  });
});
