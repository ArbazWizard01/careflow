import { Reflector } from '@nestjs/core';
import type { UserRole } from '@careflow/shared';

export const Roles = Reflector.createDecorator<readonly UserRole[]>();
