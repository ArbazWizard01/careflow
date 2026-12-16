import {
  Body,
  Controller,
  Get,
  Header,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { CurrentUser } from '../../common/auth/current-user';
import { JwtAuthGuard } from '../../common/auth/jwt-auth-guard';
import { Roles } from '../../common/auth/roles';
import { RolesGuard } from '../../common/auth/roles-guard';
import { AppointmentQueryDto } from '../appointments/appointment-dto';
import { AppointmentModule } from '../appointments/appointment-module';
import { SaveConsultationDto } from './clinical-dto';
import { ClinicalService } from './clinical-service';

const consultationExample = {
  id: 'uuid',
  symptoms: 'Fictional symptoms',
  diagnosis: 'Demonstration only',
  treatmentPlan: null,
  followUpDate: null,
  finalized: false,
  prescription: null,
};
const prescriptionExample = {
  id: 'uuid',
  issuedAt: '2030-01-07T09:00:00Z',
  instructions: null,
  items: [
    {
      medicationName: 'Fictional item A',
      dosage: 'Demo dose',
      frequency: 'Demo frequency',
      duration: 'Demo duration',
      instructions: null,
    },
  ],
  appointment: {
    id: 'uuid',
    timezone: 'Asia/Kolkata',
    doctor: { id: 'uuid', name: 'Demo doctor' },
  },
};

@ApiTags('clinical records')
@ApiBearerAuth()
@ApiResponse({ status: 400, description: 'Invalid fields or follow-up date' })
@ApiResponse({ status: 401, description: 'Authentication required' })
@ApiResponse({ status: 403, description: 'Role not permitted' })
@ApiResponse({ status: 404, description: 'No accessible or finalized record' })
@ApiResponse({
  status: 409,
  description: 'Appointment cannot accept clinical changes',
})
@ApiResponse({ status: 503, description: 'Database temporarily unavailable' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(['PATIENT', 'DOCTOR'])
@Controller()
class ClinicalController {
  constructor(private readonly clinical: ClinicalService) {}

  @Post('appointments/:id/consultation/start')
  @Roles(['DOCTOR'])
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Start an assigned consultation in its start window',
  })
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.clinical.start(user, id);
  }

  @Get('appointments/:id/consultation')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Read an assigned consultation or a finalized patient summary',
  })
  @ApiOkResponse({ schema: { example: consultationExample } })
  consultation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.clinical.consultation(user, id);
  }

  @Put('appointments/:id/consultation')
  @Roles(['DOCTOR'])
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Save an active consultation and optional prescription draft under the appointment lock',
  })
  @ApiOkResponse({ schema: { example: consultationExample } })
  save(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: SaveConsultationDto,
  ) {
    return this.clinical.save(user, id, input);
  }

  @Get('medical-history')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    schema: {
      example: {
        items: [
          {
            appointment: prescriptionExample.appointment,
            consultation: consultationExample,
          },
        ],
        page: 1,
        limit: 12,
        total: 1,
      },
    },
  })
  history(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AppointmentQueryDto,
  ) {
    return this.clinical.history(user, query);
  }

  @Get('prescriptions')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    schema: {
      example: { items: [prescriptionExample], page: 1, limit: 12, total: 1 },
    },
  })
  prescriptions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AppointmentQueryDto,
  ) {
    return this.clinical.prescriptions(user, query);
  }

  @Get('prescriptions/:id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ schema: { example: prescriptionExample } })
  prescription(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.clinical.prescription(user, id);
  }
}

@Module({
  imports: [AppointmentModule],
  controllers: [ClinicalController],
  providers: [ClinicalService],
})
export class ClinicalModule {}
