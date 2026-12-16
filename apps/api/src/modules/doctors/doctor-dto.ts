import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsUUID, Matches, Max, Min } from 'class-validator';
import {
  EmailField,
  NullableText,
  OptionalField,
  PasswordField,
  TrimmedText,
} from '../../common/validation/fields';

export class PageQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @OptionalField()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page?: number;

  @ApiPropertyOptional({ default: 12, maximum: 50 })
  @OptionalField()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @ApiPropertyOptional()
  @OptionalField()
  @TrimmedText(100, 0)
  search?: string;

  @ApiPropertyOptional()
  @OptionalField()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  specialization?: string;

  @ApiPropertyOptional()
  @OptionalField()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  available?: boolean;
}

export class UpdateDoctorDto {
  @ApiPropertyOptional()
  @OptionalField()
  @TrimmedText(120, 2)
  name?: string;

  @NullableText(32)
  phone?: string | null;

  @ApiPropertyOptional()
  @OptionalField()
  @IsUUID()
  specializationId?: string;

  @ApiPropertyOptional()
  @OptionalField()
  @TrimmedText(200)
  qualification?: string;

  @ApiPropertyOptional()
  @OptionalField()
  @IsInt()
  @Min(0)
  @Max(80)
  experienceYears?: number;

  @ApiPropertyOptional()
  @OptionalField()
  @TrimmedText(4000, 0)
  biography?: string;

  @ApiPropertyOptional({ example: '750.00' })
  @OptionalField()
  @Matches(/^\d{1,8}(?:\.\d{1,2})?$/)
  consultationFee?: string;

  @ApiPropertyOptional()
  @OptionalField()
  @IsInt()
  @Min(5)
  @Max(180)
  consultationDuration?: number;

  @ApiPropertyOptional()
  @OptionalField()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @OptionalField()
  @IsBoolean()
  isAvailable?: boolean;
}

export class CreateDoctorDto {
  @ApiProperty()
  @TrimmedText(120, 2)
  name!: string;

  @EmailField()
  email!: string;

  @PasswordField()
  password!: string;

  @NullableText(32)
  phone?: string | null;

  @ApiProperty()
  @IsUUID()
  specializationId!: string;

  @ApiProperty()
  @TrimmedText(200)
  qualification!: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(80)
  experienceYears!: number;

  @ApiProperty()
  @TrimmedText(4000, 0)
  biography!: string;

  @ApiProperty({ example: '750.00' })
  @Matches(/^\d{1,8}(?:\.\d{1,2})?$/)
  consultationFee!: string;

  @ApiProperty()
  @IsInt()
  @Min(5)
  @Max(180)
  consultationDuration!: number;
}
