import {
  Body,
  Controller,
  Get,
  Header,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiProperty,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { APPOINTMENT_STATUSES } from '@careflow/shared';

import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { CurrentUser } from '../../common/auth/current-user';
import { JwtAuthGuard } from '../../common/auth/jwt-auth-guard';
import { Roles } from '../../common/auth/roles';
import { RolesGuard } from '../../common/auth/roles-guard';
import {
  AppointmentQueryDto,
  BookAppointmentDto,
  CancelAppointmentDto,
  RescheduleDto,
  UpdateAppointmentStatusDto,
} from './appointment-dto';
import { AppointmentService } from './appointment-service';

class AppointmentResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date-time' }) startAt!: string;
  @ApiProperty({ format: 'date-time' }) endAt!: string;
  @ApiProperty({ enum: APPOINTMENT_STATUSES }) status!: string;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ type: String, nullable: true }) cancellationReason!:
    string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  completedAt!: string | null;
  @ApiProperty() timezone!: string;
  @ApiProperty({
    example: {
      id: 'uuid',
      name: 'Demo doctor',
      avatarUrl: null,
      specialization: 'Cardiology',
    },
  })
  doctor!: object;
  @ApiProperty({ example: { name: 'Demo patient', avatarUrl: null } })
  patient!: object;
}

const pageSchema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: { $ref: getSchemaPath(AppointmentResponse) },
    },
    page: { type: 'integer' },
    limit: { type: 'integer' },
    total: { type: 'integer' },
  },
};

@ApiTags('appointments')
@ApiBearerAuth()
@ApiExtraModels(AppointmentResponse)
@ApiResponse({ status: 400, description: 'Invalid fields or date range' })
@ApiResponse({ status: 401, description: 'Authentication required' })
@ApiResponse({ status: 403, description: 'Role not permitted' })
@ApiResponse({
  status: 404,
  description: 'No accessible appointment or doctor',
})
@ApiResponse({
  status: 409,
  description: 'Slot unavailable or invalid status transition',
})
@ApiResponse({ status: 503, description: 'Database temporarily unavailable' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('appointments')
class AppointmentController {
  constructor(private readonly appointments: AppointmentService) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @Roles(['PATIENT'])
  @ApiCreatedResponse({ type: AppointmentResponse })
  book(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: BookAppointmentDto,
  ) {
    return this.appointments.book(user, body);
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ schema: pageSchema })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AppointmentQueryDto,
  ) {
    return this.appointments.list(user, query);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: AppointmentResponse })
  detail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.appointments.detail(user, id);
  }

  @Patch(':id/cancel')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: AppointmentResponse })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CancelAppointmentDto,
  ) {
    return this.appointments.cancel(user, id, body.reason);
  }

  @Patch(':id/reschedule')
  @Roles(['PATIENT'])
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: AppointmentResponse })
  reschedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RescheduleDto,
  ) {
    return this.appointments.reschedule(user, id, body.startAt);
  }

  @Patch(':id/status')
  @Roles(['DOCTOR'])
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: AppointmentResponse })
  status(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAppointmentStatusDto,
  ) {
    return this.appointments.updateStatus(user, id, body.status);
  }
}

@ApiTags('administration')
@ApiBearerAuth()
@ApiExtraModels(AppointmentResponse)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(['ADMIN'])
@Controller('admin/appointments')
class AdminAppointmentController {
  constructor(private readonly appointments: AppointmentService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ schema: pageSchema })
  @ApiResponse({ status: 403, description: 'Administrator role required' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AppointmentQueryDto,
  ) {
    return this.appointments.list(user, query);
  }
}

@ApiTags('dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('dashboard')
class DashboardController {
  constructor(private readonly appointments: AppointmentService) {}

  @Get('appointment-statuses')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(RolesGuard)
  @Roles(['ADMIN'])
  statusDistribution() {
    return this.appointments.statusDistribution();
  }

  @Get('counts')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    schema: {
      example: { role: 'PATIENT', upcoming: 1, completed: 2, prescriptions: 1 },
    },
  })
  counts(@CurrentUser() user: AuthenticatedUser) {
    return this.appointments.counts(user);
  }
}

@Module({
  controllers: [
    AppointmentController,
    AdminAppointmentController,
    DashboardController,
  ],
  providers: [AppointmentService],
  exports: [AppointmentService],
})
export class AppointmentModule {}
