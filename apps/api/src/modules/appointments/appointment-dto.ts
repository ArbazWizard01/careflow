import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_VIEWS,
  type AppointmentStatus,
  type AppointmentView,
  type DoctorStatusChange,
} from '@careflow/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { OptionalField, TrimmedText } from '../../common/validation/fields';

const INSTANT =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class RescheduleDto {
  @ApiProperty({
    format: 'date-time',
    description: 'Slot start as an ISO instant with UTC offset',
  })
  @IsISO8601({ strict: true })
  @Matches(INSTANT)
  startAt!: string;
}

export class BookAppointmentDto extends RescheduleDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  doctorId!: string;

  @ApiProperty({ minLength: 3, maxLength: 1000 })
  @TrimmedText(1000, 3)
  reason!: string;
}

export class CancelAppointmentDto {
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @TrimmedText(500, 3)
  reason!: string;
}

export class UpdateAppointmentStatusDto {
  @ApiProperty({ enum: ['CONFIRMED', 'COMPLETED', 'NO_SHOW'] })
  @IsIn(['CONFIRMED', 'COMPLETED', 'NO_SHOW'])
  status!: DoctorStatusChange;
}

export class AppointmentQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @OptionalField()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 12 })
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

  @ApiPropertyOptional({ format: 'uuid' })
  @OptionalField()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional({ enum: APPOINTMENT_STATUSES })
  @OptionalField()
  @IsIn(APPOINTMENT_STATUSES)
  status?: AppointmentStatus;

  @ApiPropertyOptional({ enum: APPOINTMENT_VIEWS })
  @OptionalField()
  @IsIn(APPOINTMENT_VIEWS)
  view?: AppointmentView;

  @ApiPropertyOptional({
    format: 'date',
    description: 'Inclusive clinic-local date',
  })
  @OptionalField()
  @Matches(DATE)
  from?: string;

  @ApiPropertyOptional({
    format: 'date',
    description: 'Inclusive clinic-local date',
  })
  @OptionalField()
  @Matches(DATE)
  to?: string;
}
