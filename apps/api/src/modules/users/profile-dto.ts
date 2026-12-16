import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsObject,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  NullableText,
  OptionalField,
  TrimmedText,
} from '../../common/validation/fields';

export class PatientFieldsDto {
  @ApiPropertyOptional({ type: String, nullable: true, example: '1990-05-21' })
  @OptionalField(true)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateOfBirth?: string | null;

  @NullableText(40)
  gender?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @OptionalField(true)
  @Matches(/^(?:A|B|AB|O)[+-]$/)
  bloodGroup?: string | null;

  @NullableText(500)
  address?: string | null;

  @NullableText(120)
  emergencyContactName?: string | null;

  @NullableText(32)
  emergencyContactPhone?: string | null;
}

export class DoctorFieldsDto {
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
}

export class UpdateProfileDto {
  @ApiPropertyOptional()
  @OptionalField()
  @TrimmedText(120, 2)
  name?: string;

  @NullableText(32)
  phone?: string | null;

  @ApiPropertyOptional({ type: PatientFieldsDto })
  @OptionalField()
  @IsObject()
  @ValidateNested()
  @Type(() => PatientFieldsDto)
  patientProfile?: PatientFieldsDto;

  @ApiPropertyOptional({ type: DoctorFieldsDto })
  @OptionalField()
  @IsObject()
  @ValidateNested()
  @Type(() => DoctorFieldsDto)
  doctorProfile?: DoctorFieldsDto;
}
