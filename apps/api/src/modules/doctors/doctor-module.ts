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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { JwtAuthGuard } from '../../common/auth/jwt-auth-guard';
import { Roles } from '../../common/auth/roles';
import { RolesGuard } from '../../common/auth/roles-guard';
import { CreateDoctorDto, PageQueryDto, UpdateDoctorDto } from './doctor-dto';
import { DoctorService } from './doctor-service';

@ApiTags('doctors')
@Controller('doctors')
class PublicDoctorController {
  constructor(private readonly doctors: DoctorService) {}

  @Get()
  list(@Query() query: PageQueryDto) {
    return this.doctors.list(query, false);
  }

  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.doctors.publicDetails(id);
  }
}

@ApiTags('administration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(['ADMIN'])
@Controller('admin')
class AdminDoctorController {
  constructor(private readonly doctors: DoctorService) {}

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  overview() {
    return this.doctors.overview();
  }

  @Get('doctors')
  @Header('Cache-Control', 'no-store')
  list(@Query() query: PageQueryDto) {
    return this.doctors.list(query, true);
  }

  @Post('doctors')
  create(@Body() input: CreateDoctorDto) {
    return this.doctors.create(input);
  }

  @Patch('doctors/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateDoctorDto,
  ) {
    return this.doctors.update(id, input);
  }
}

@Module({
  controllers: [PublicDoctorController, AdminDoctorController],
  providers: [DoctorService],
  exports: [DoctorService],
})
export class DoctorModule {}
