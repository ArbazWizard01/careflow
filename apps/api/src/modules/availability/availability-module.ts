import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { CurrentUser } from '../../common/auth/current-user';
import { JwtAuthGuard } from '../../common/auth/jwt-auth-guard';
import { Roles } from '../../common/auth/roles';
import { RolesGuard } from '../../common/auth/roles-guard';
import {
  SlotQueryDto,
  TimeOffDto,
  UpdateScheduleDto,
  WorkingPeriodDto,
} from './availability-dto';
import { AvailabilityService } from './availability-service';

@ApiTags('clinic')
@Controller('clinic')
class ClinicSettingsController {
  constructor(private readonly availability: AvailabilityService) {}
  @Get('settings')
  settings() {
    return { timezone: this.availability.timezone };
  }
}

@ApiTags('schedule')
@Controller('doctors')
class PublicSlotsController {
  constructor(private readonly service: AvailabilityService) {}

  @Get(':id/slots')
  @Header('Cache-Control', 'no-store')
  slots(@Param('id', ParseUUIDPipe) id: string, @Query() query: SlotQueryDto) {
    return this.service.slots(id, query);
  }
}

@ApiTags('schedule')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(['DOCTOR'])
@Controller('schedule')
class ScheduleController {
  constructor(private readonly service: AvailabilityService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.service.schedule(user.id);
  }

  @Patch()
  settings(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateScheduleDto,
  ) {
    return this.service.updateSettings(user.id, body);
  }

  @Post('periods')
  createPeriod(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: WorkingPeriodDto,
  ) {
    return this.service.savePeriod(user.id, body);
  }

  @Patch('periods/:id')
  updatePeriod(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: WorkingPeriodDto,
  ) {
    return this.service.savePeriod(user.id, body, id);
  }

  @Delete('periods/:id')
  @HttpCode(204)
  removePeriod(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deletePeriod(user.id, id);
  }

  @Post('time-off')
  createTimeOff(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: TimeOffDto,
  ) {
    return this.service.saveTimeOff(user.id, body);
  }

  @Patch('time-off/:id')
  updateTimeOff(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TimeOffDto,
  ) {
    return this.service.saveTimeOff(user.id, body, id);
  }

  @Delete('time-off/:id')
  @HttpCode(204)
  removeTimeOff(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deleteTimeOff(user.id, id);
  }
}

@Module({
  controllers: [
    PublicSlotsController,
    ScheduleController,
    ClinicSettingsController,
  ],
  providers: [AvailabilityService],
  exports: [AvailabilityService],
})
export class AvailabilityModule {}
