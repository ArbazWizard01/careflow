import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  PartialType,
} from '@nestjs/swagger';
import { Matches } from 'class-validator';

import { JwtAuthGuard } from '../../common/auth/jwt-auth-guard';
import { Roles } from '../../common/auth/roles';
import { RolesGuard } from '../../common/auth/roles-guard';
import { NullableText, TrimmedText } from '../../common/validation/fields';
import { PrismaService } from '../../prisma/prisma-service';
import type { Prisma } from '../../generated/prisma/client';

export const SPECIALIZATION_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
} satisfies Prisma.SpecializationSelect;

class SpecializationDto {
  @ApiProperty()
  @TrimmedText(120, 2)
  name!: string;

  @ApiProperty()
  @TrimmedText(120, 2)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @NullableText(2000)
  @ApiPropertyOptional()
  description?: string | null;
}

class UpdateSpecializationDto extends PartialType(SpecializationDto, {
  skipNullProperties: false,
}) {}

@Injectable()
export class SpecializationService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.specialization.findMany({
      select: SPECIALIZATION_SELECT,
      orderBy: { name: 'asc' },
    });
  }
}

@ApiTags('specializations')
@Controller('specializations')
class SpecializationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly specializations: SpecializationService,
  ) {}

  @Get()
  list() {
    return this.specializations.list();
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['ADMIN'])
  create(@Body() body: SpecializationDto) {
    return this.prisma.specialization.create({
      data: { name: body.name, slug: body.slug, description: body.description },
      select: SPECIALIZATION_SELECT,
    });
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['ADMIN'])
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateSpecializationDto,
  ) {
    return this.prisma.specialization.update({
      where: { id },
      data: { name: body.name, slug: body.slug, description: body.description },
      select: SPECIALIZATION_SELECT,
    });
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['ADMIN'])
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.specialization.delete({ where: { id } });
  }
}

@Module({
  controllers: [SpecializationController],
  providers: [SpecializationService],
  exports: [SpecializationService],
})
export class SpecializationModule {}
