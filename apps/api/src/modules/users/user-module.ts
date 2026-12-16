import { PublicHttpException } from '../../common/filters/http-exception-filter';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { SelfProfile } from '@careflow/shared';

import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { CurrentUser } from '../../common/auth/current-user';
import { JwtAuthGuard } from '../../common/auth/jwt-auth-guard';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma-service';
import { SESSION_USER_SELECT } from '../auth/auth-service';
import { SPECIALIZATION_SELECT } from '../specializations/specialization-module';
import { UpdateProfileDto } from './profile-dto';
import {
  AVATAR_MAX_BYTES,
  AvatarStorage,
  normalizeAvatar,
} from './avatar-storage';

const PROFILE_SELECT = {
  ...SESSION_USER_SELECT,
  patientProfile: {
    select: {
      dateOfBirth: true,
      gender: true,
      bloodGroup: true,
      address: true,
      emergencyContactName: true,
      emergencyContactPhone: true,
    },
  },
  doctorProfile: {
    select: {
      id: true,
      qualification: true,
      experienceYears: true,
      biography: true,
      consultationFee: true,
      specialization: { select: SPECIALIZATION_SELECT },
    },
  },
} satisfies Prisma.UserSelect;

function projectProfile(
  row: Prisma.UserGetPayload<{ select: typeof PROFILE_SELECT }>,
): SelfProfile {
  const { patientProfile, doctorProfile } = row;
  return {
    ...row,
    patientProfile:
      row.role === 'PATIENT' && patientProfile
        ? {
            ...patientProfile,
            dateOfBirth:
              patientProfile.dateOfBirth?.toISOString().slice(0, 10) ?? null,
          }
        : null,
    doctorProfile:
      row.role === 'DOCTOR' && doctorProfile
        ? {
            ...doctorProfile,
            consultationFee: doctorProfile.consultationFee.toFixed(2),
          }
        : null,
  };
}

function birthDate(value: string | null | undefined) {
  if (!value) return value;
  const date = new Date(value + 'T00:00:00.000Z');
  if (
    !Number.isFinite(+date) ||
    date.toISOString().slice(0, 10) !== value ||
    date > new Date() ||
    date.getUTCFullYear() < 1900
  ) {
    throw new PublicHttpException('Enter a valid date of birth.', 400);
  }
  return date;
}

@ApiTags('profile')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users/me')
class UserController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly photos: AvatarStorage,
  ) {}

  @Post('avatar')
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 8,
      ttl: 60_000,
      getTracker: (request) =>
        (request.user as AuthenticatedUser | undefined)?.id ?? 'anonymous',
    },
  })
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: AVATAR_MAX_BYTES, files: 1, parts: 2 },
    }),
  )
  @Header('Cache-Control', 'no-store')
  async upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() photo?: { mimetype: string; buffer: Buffer },
  ) {
    await this.photos.replace(user.id, await normalizeAvatar(photo));
    return this.get(user);
  }

  @Delete('avatar')
  @Header('Cache-Control', 'no-store')
  async removeAvatar(@CurrentUser() user: AuthenticatedUser) {
    await this.photos.remove(user.id);
    return this.get(user);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async get(@CurrentUser() user: AuthenticatedUser) {
    return projectProfile(
      await this.prisma.user.findUniqueOrThrow({
        where: { id: user.id, isActive: true },
        select: PROFILE_SELECT,
      }),
    );
  }

  @Patch()
  @Header('Cache-Control', 'no-store')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: UpdateProfileDto,
  ) {
    const { patientProfile, doctorProfile } = input;
    if (
      (patientProfile && user.role !== 'PATIENT') ||
      (doctorProfile && user.role !== 'DOCTOR')
    ) {
      throw new PublicHttpException(
        'You cannot change this type of profile.',
        403,
      );
    }
    const row = await this.prisma.user.update({
      where: { id: user.id, role: user.role, isActive: true },
      data: {
        name: input.name,
        phone: input.phone,
        patientProfile: patientProfile
          ? {
              update: {
                dateOfBirth: birthDate(patientProfile.dateOfBirth),
                gender: patientProfile.gender,
                bloodGroup: patientProfile.bloodGroup,
                address: patientProfile.address,
                emergencyContactName: patientProfile.emergencyContactName,
                emergencyContactPhone: patientProfile.emergencyContactPhone,
              },
            }
          : undefined,
        doctorProfile: doctorProfile
          ? {
              update: {
                qualification: doctorProfile.qualification,
                experienceYears: doctorProfile.experienceYears,
                biography: doctorProfile.biography,
              },
            }
          : undefined,
      },
      select: PROFILE_SELECT,
    });
    return projectProfile(row);
  }
}

@Controller('users/avatars')
class PublicAvatarController {
  constructor(private readonly photos: AvatarStorage) {}

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    const photo = await this.photos.read(id);
    return new StreamableFile(photo.image, { type: 'image/webp' });
  }
}

@Module({
  controllers: [UserController, PublicAvatarController],
  providers: [AvatarStorage],
})
export class UserModule {}
