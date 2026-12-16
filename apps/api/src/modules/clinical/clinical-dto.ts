import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsObject,
  Matches,
  ValidateNested,
} from 'class-validator';
import {
  NullableText,
  OptionalField,
  TrimmedText,
} from '../../common/validation/fields';

export class MedicationDto {
  @ApiProperty() @TrimmedText(200) medicationName!: string;
  @ApiProperty() @TrimmedText(120) dosage!: string;
  @ApiProperty() @TrimmedText(120) frequency!: string;
  @ApiProperty() @TrimmedText(120) duration!: string;
  @NullableText(500) instructions?: string | null;
}

export class PrescriptionDraftDto {
  @NullableText(1000)
  instructions?: string | null;

  @ApiProperty({ type: [MedicationDto], minItems: 1, maxItems: 20 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => MedicationDto)
  items!: MedicationDto[];
}

export class SaveConsultationDto {
  @ApiProperty({ maxLength: 4000 })
  @TrimmedText(4000, 0)
  symptoms!: string;

  @ApiProperty({ maxLength: 4000 })
  @TrimmedText(4000, 0)
  diagnosis!: string;

  @NullableText(5000)
  clinicalNotes?: string | null;

  @NullableText(5000)
  treatmentPlan?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @OptionalField(true)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  followUpDate?: string | null;

  @ApiPropertyOptional({ type: PrescriptionDraftDto, nullable: true })
  @OptionalField(true)
  @IsObject()
  @ValidateNested()
  @Type(() => PrescriptionDraftDto)
  prescription?: PrescriptionDraftDto | null;
}
