import { PartialType } from '@nestjs/swagger';
import { CreateShelterApplicationDto } from './create-shelter-application.dto.js';

/**
 * 신청 보완 제출 (NEEDS_REVISION일 때만). 바꾸는 필드만 보낸다.
 * documents를 보내면 서류 전체를 그 목록으로 바꾼다.
 */
export class UpdateShelterApplicationDto extends PartialType(CreateShelterApplicationDto) {}
