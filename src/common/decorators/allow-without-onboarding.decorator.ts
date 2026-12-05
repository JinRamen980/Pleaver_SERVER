import { SetMetadata } from '@nestjs/common';

export const ALLOW_WITHOUT_ONBOARDING = 'allowWithoutOnboarding';

/**
 * 가입 정보 입력(onboarding) 전에도 호출할 수 있는 API에 붙인다.
 * 붙이지 않은 API는 JwtAuthGuard가 403 ONBOARDING_REQUIRED로 막는다.
 */
export const AllowWithoutOnboarding = () => SetMetadata(ALLOW_WITHOUT_ONBOARDING, true);
