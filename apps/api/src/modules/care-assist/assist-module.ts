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
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, IsUUID, MaxLength } from 'class-validator';
import { z } from 'zod';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { CurrentUser } from '../../common/auth/current-user';
import { JwtAuthGuard } from '../../common/auth/jwt-auth-guard';
import { Roles } from '../../common/auth/roles';
import { RolesGuard } from '../../common/auth/roles-guard';
import { PublicHttpException } from '../../common/filters/http-exception-filter';
import { AppointmentModule } from '../appointments/appointment-module';
import { AvailabilityModule } from '../availability/availability-module';
import { DoctorModule } from '../doctors/doctor-module';
import { SpecializationModule } from '../specializations/specialization-module';
import { ActionService, actionInput } from './action-service';
import { AssistConfig } from './assist-config';
import { AssistService } from './assist-service';
import { ConversationService } from './conversation-service';
import { GeminiProvider } from './gemini-provider';
import { ToolRegistry } from './tool-registry';
import { UsageService } from './usage-service';

class MessageDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  requestId!: string;

  @ApiProperty({ maxLength: 4000 })
  @IsString()
  @MaxLength(4000)
  text!: string;
}

class ConversationTitleDto {
  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MaxLength(80)
  title!: string;
}

const prepareSchema = z.strictObject({
  requestId: z.uuid(),
  action: actionInput,
});
const slotsSchema = z.strictObject({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  appointmentId: z.uuid().optional(),
});

@Controller('care-assist')
@ApiTags('CareAssist')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(['PATIENT'])
class AssistController {
  constructor(
    private readonly usage: UsageService,
    private readonly conversations: ConversationService,
    private readonly assist: AssistService,
    private readonly actions: ActionService,
    private readonly tools: ToolRegistry,
  ) {}

  @Get('usage')
  @Header('Cache-Control', 'private, no-store')
  info(@CurrentUser() user: AuthenticatedUser) {
    return this.usage.info(user.id);
  }

  @Get('conversations')
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.conversations.list(user.id);
  }

  @Post('conversations')
  @Header('Cache-Control', 'private, no-store')
  create(@CurrentUser() user: AuthenticatedUser) {
    return this.conversations.create(user.id);
  }

  @Get('conversations/:id')
  @Header('Cache-Control', 'private, no-store')
  detail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.conversations.detail(user.id, id);
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.conversations.remove(user.id, id);
  }

  @Patch('conversations/:id')
  @Header('Cache-Control', 'private, no-store')
  rename(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ConversationTitleDto,
  ) {
    return this.conversations.rename(user.id, id, body.title);
  }

  @Post('conversations/:id/messages')
  @Header('Cache-Control', 'private, no-store')
  send(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MessageDto,
  ) {
    return this.assist.send(user, id, body.requestId, body.text);
  }

  @Get('doctors/:id/slots')
  @Header('Cache-Control', 'private, no-store')
  slots(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) doctorId: string,
    @Query() input: unknown,
  ) {
    const data = slotsSchema.safeParse(input);
    if (!data.success)
      throw new PublicHttpException('Choose a valid clinic date.', 400);
    if (data.data.appointmentId)
      return this.tools.run(user, 'prepare_reschedule', data.data);
    return this.tools.slots(doctorId, data.data.date);
  }

  @Post('actions')
  @Header('Cache-Control', 'private, no-store')
  prepare(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    const input = prepareSchema.safeParse(body);
    if (!input.success)
      throw new PublicHttpException(
        'Review the appointment fields and try again.',
        400,
      );
    return this.actions.prepare(user, input.data.requestId, input.data.action);
  }

  @Get('actions/:id')
  @Header('Cache-Control', 'private, no-store')
  action(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.actions.get(user.id, id);
  }

  @Post('actions/:id/confirm')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: unknown,
  ) {
    if (!z.strictObject({}).safeParse(input ?? {}).success)
      throw new PublicHttpException(
        'Confirm the prepared action by its ID only.',
        400,
      );
    return this.actions.confirm(user, id);
  }
}

@Module({
  imports: [
    AppointmentModule,
    AvailabilityModule,
    DoctorModule,
    SpecializationModule,
  ],
  controllers: [AssistController],
  providers: [
    AssistConfig,
    AssistService,
    ConversationService,
    UsageService,
    GeminiProvider,
    ToolRegistry,
    ActionService,
  ],
})
export class AssistModule {}
