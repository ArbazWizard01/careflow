import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AdminDoctor, DoctorDetails } from '@careflow/shared';

import type { Environment } from '../../config/environment';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma-service';
import { hashPassword } from '../auth/auth-service';
import {
  assertAppointmentsFit,
  BLOCKING_STATUSES,
  lockDoctor,
} from '../availability/scheduling';
import { SPECIALIZATION_SELECT } from '../specializations/specialization-module';
import type {
  CreateDoctorDto,
  PageQueryDto,
  UpdateDoctorDto,
} from './doctor-dto';

const PUBLIC_SELECT = {
  id: true,
  specialization: { select: SPECIALIZATION_SELECT },
  qualification: true,
  experienceYears: true,
  biography: true,
  consultationFee: true,
  consultationDuration: true,
  isAvailable: true,
  user: { select: { name: true, avatarUrl: true } },
} satisfies Prisma.DoctorProfileSelect;

const ADMIN_SELECT = {
  ...PUBLIC_SELECT,
  user: {
    select: {
      ...PUBLIC_SELECT.user.select,
      email: true,
      phone: true,
      isActive: true,
    },
  },
} satisfies Prisma.DoctorProfileSelect;

type DoctorRow = Prisma.DoctorProfileGetPayload<{
  select: typeof PUBLIC_SELECT;
}>;
type AdminRow = Prisma.DoctorProfileGetPayload<{ select: typeof ADMIN_SELECT }>;

function publicDoctor(row: DoctorRow): DoctorDetails {
  const { user, consultationFee, ...profile } = row;
  return {
    ...profile,
    name: user.name,
    avatarUrl: user.avatarUrl,
    consultationFee: consultationFee.toFixed(2),
  };
}

function adminDoctor(row: AdminRow): AdminDoctor {
  return {
    ...publicDoctor(row),
    email: row.user.email,
    phone: row.user.phone,
    isActive: row.user.isActive,
  };
}

@Injectable()
export class DoctorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async list(query: PageQueryDto, includeInactive: boolean) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const where: Prisma.DoctorProfileWhereInput = {
      user: {
        role: 'DOCTOR',
        isActive: includeInactive ? undefined : true,
        name: query.search ? { contains: query.search } : undefined,
      },
      specialization: query.specialization
        ? { slug: query.specialization }
        : undefined,
      isAvailable: query.available,
    };
    const options = {
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
    } satisfies Prisma.DoctorProfileFindManyArgs;
    if (includeInactive) {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.doctorProfile.findMany({
          ...options,
          select: ADMIN_SELECT,
        }),
        this.prisma.doctorProfile.count({ where }),
      ]);
      return { items: rows.map(adminDoctor), page, limit, total };
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.doctorProfile.findMany({ ...options, select: PUBLIC_SELECT }),
      this.prisma.doctorProfile.count({ where }),
    ]);
    return { items: rows.map(publicDoctor), page, limit, total };
  }

  async publicDetails(id: string) {
    const row = await this.prisma.doctorProfile.findFirstOrThrow({
      where: { id, user: { role: 'DOCTOR', isActive: true } },
      select: PUBLIC_SELECT,
    });
    return publicDoctor(row);
  }

  async directoryCandidates(options: {
    specialty?: string;
    ids?: string[];
    exclude?: string[];
    cheapest?: boolean;
  }) {
    const rows = await this.prisma.doctorProfile.findMany({
      where: {
        isAvailable: true,
        user: { role: 'DOCTOR', isActive: true },
        specialization: options.specialty
          ? { slug: options.specialty }
          : undefined,
        id: { in: options.ids, notIn: options.exclude },
      },
      orderBy: options.cheapest
        ? [{ consultationFee: 'asc' }, { id: 'asc' }]
        : [{ user: { name: 'asc' } }, { id: 'asc' }],
      take: options.cheapest ? 1 : 12,
      select: PUBLIC_SELECT,
    });
    return rows.map(publicDoctor);
  }

  async create(input: CreateDoctorDto) {
    const passwordHash = await hashPassword(input.password);
    const row = await this.prisma.doctorProfile.create({
      data: {
        user: {
          create: {
            role: 'DOCTOR',
            name: input.name,
            email: input.email,
            phone: input.phone,
            passwordHash,
          },
        },
        specialization: { connect: { id: input.specializationId } },
        qualification: input.qualification,
        experienceYears: input.experienceYears,
        biography: input.biography,
        consultationFee: input.consultationFee,
        consultationDuration: input.consultationDuration,
      },
      select: ADMIN_SELECT,
    });
    return adminDoctor(row);
  }

  async update(id: string, input: UpdateDoctorDto) {
    return this.prisma.$transaction(
      async (tx) => {
        await lockDoctor(tx, id);
        const existing = await tx.doctorProfile.findUniqueOrThrow({
          where: { id },
          select: {
            userId: true,
            consultationDuration: true,
            isAvailable: true,
          },
        });
        const duration =
          input.consultationDuration ?? existing.consultationDuration;
        const available = input.isAvailable ?? existing.isAvailable;
        if (
          duration !== existing.consultationDuration ||
          available !== existing.isAvailable
        ) {
          const periods = await tx.doctorAvailability.findMany({
            where: { doctorId: id },
          });
          await assertAppointmentsFit(
            tx,
            id,
            periods,
            duration,
            this.config.get('CLINIC_TIMEZONE', { infer: true }),
            available,
          );
        }
        const row = await tx.doctorProfile.update({
          where: { id },
          data: {
            user: {
              update: {
                name: input.name,
                phone: input.phone,
                isActive: input.isActive,
              },
            },
            specialization: input.specializationId
              ? { connect: { id: input.specializationId } }
              : undefined,
            qualification: input.qualification,
            experienceYears: input.experienceYears,
            biography: input.biography,
            consultationFee: input.consultationFee,
            consultationDuration: input.consultationDuration,
            isAvailable: input.isAvailable,
          },
          select: ADMIN_SELECT,
        });
        if (input.isActive === false) {
          await tx.refreshToken.updateMany({
            where: { userId: existing.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        return adminDoctor(row);
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  async overview() {
    const [activeDoctors, patients, specializations, upcomingAppointments] =
      await this.prisma.$transaction([
        this.prisma.doctorProfile.count({
          where: { user: { isActive: true, role: 'DOCTOR' } },
        }),
        this.prisma.patientProfile.count(),
        this.prisma.specialization.count(),
        this.prisma.appointment.count({
          where: {
            startAt: { gte: new Date() },
            status: { in: [...BLOCKING_STATUSES] },
          },
        }),
      ]);
    return { activeDoctors, patients, specializations, upcomingAppointments };
  }
}
