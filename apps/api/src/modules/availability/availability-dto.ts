import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { NullableText, OptionalField } from '../../common/validation/fields';

export class WorkingPeriodDto {
  @ApiProperty({ minimum: 1, maximum: 7 })
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek!: number;

  @ApiProperty({ minimum: 0, maximum: 1439 })
  @IsInt()
  @Min(0)
  @Max(1439)
  startTime!: number;

  @ApiProperty({ minimum: 1, maximum: 1440 })
  @IsInt()
  @Min(1)
  @Max(1440)
  endTime!: number;

  @ApiPropertyOptional({ default: true })
  @OptionalField()
  @IsBoolean()
  isActive?: boolean;
}

export class TimeOffDto {
  @ApiProperty({
    description: 'Clinic-local ISO date and time or an ISO instant with offset',
  })
  @IsString()
  @MaxLength(35)
  startAt!: string;

  @ApiProperty({
    description: 'Clinic-local ISO date and time or an ISO instant with offset',
  })
  @IsString()
  @MaxLength(35)
  endAt!: string;

  @NullableText(500)
  reason?: string | null;
}

export class UpdateScheduleDto {
  @ApiPropertyOptional({ minimum: 5, maximum: 180 })
  @OptionalField()
  @IsInt()
  @Min(5)
  @Max(180)
  consultationDuration?: number;

  @ApiPropertyOptional()
  @OptionalField()
  @IsBoolean()
  isAvailable?: boolean;
}

export class SlotQueryDto {
  @ApiPropertyOptional({ example: '2026-12-24' })
  @OptionalField()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 14, default: 7 })
  @OptionalField()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(14)
  days?: number;
}
