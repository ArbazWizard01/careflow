import {
  BCRYPT_PASSWORD_MAX_BYTES,
  DEMO_PASSWORD_MIN_LENGTH,
  isBcryptPassword,
} from '@careflow/shared';
import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  MaxLength,
  MinLength,
  ValidateBy,
  ValidateIf,
} from 'class-validator';

import { normalizeEmail } from '../utils/normalize-email';

export function OptionalField(nullable = false) {
  return ValidateIf(
    (_object: unknown, value: unknown) =>
      value !== undefined && (!nullable || value !== null),
  );
}

export function TrimmedText(max: number, min = 1) {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim() : value,
    ),
    IsString(),
    MinLength(min),
    MaxLength(max),
  );
}

export function EmailField() {
  return applyDecorators(
    ApiProperty({ format: 'email', maxLength: 254 }),
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? normalizeEmail(value) : value,
    ),
    IsEmail(),
    MaxLength(254),
  );
}

export function PasswordField(minimum = DEMO_PASSWORD_MIN_LENGTH) {
  return applyDecorators(
    ApiProperty({
      minLength: minimum,
      maxLength: BCRYPT_PASSWORD_MAX_BYTES,
      format: 'password',
    }),
    IsString(),
    MinLength(minimum),
    ValidateBy({
      name: 'bcryptPassword',
      validator: {
        validate(value: unknown) {
          return typeof value === 'string' && isBcryptPassword(value);
        },
      },
    }),
  );
}

export function NullableText(max: number) {
  return applyDecorators(
    ApiPropertyOptional({ type: String, nullable: true, maxLength: max }),
    OptionalField(true),
    TrimmedText(max),
  );
}
