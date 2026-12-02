import { Reflector } from '@nestjs/core';
import type { Role } from '../types/auth-user.js';

/** 역할 제한. RolesGuard와 함께 쓴다: @UseGuards(JwtAuthGuard, RolesGuard) @Roles(['SHELTER']) */
export const Roles = Reflector.createDecorator<Role[]>();
