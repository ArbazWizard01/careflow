import { SLOT_STATUSES, USER_ROLES } from '@careflow/shared';
import { z } from 'zod';

import { apiClient, secureClient } from '@/lib/api-client';

const specialization = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
});
const doctor = z.object({
  id: z.string(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  specialization,
  qualification: z.string(),
  experienceYears: z.number(),
  biography: z.string(),
  consultationFee: z.string(),
  consultationDuration: z.number(),
  isAvailable: z.boolean(),
});
const adminDoctor = doctor.extend({
  email: z.string(),
  phone: z.string().nullable(),
  isActive: z.boolean(),
});
const period = z.object({
  id: z.string(),
  dayOfWeek: z.number(),
  startTime: z.number(),
  endTime: z.number(),
  isActive: z.boolean(),
});
const timeOff = z.object({
  id: z.string(),
  startAt: z.string(),
  endAt: z.string(),
  reason: z.string().nullable(),
});
const timezone = z.string().refine((zone) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
});
const schedule = z.object({
  timezone,
  consultationDuration: z.number(),
  isAvailable: z.boolean(),
  workingPeriods: z.array(period),
  timeOff: z.array(timeOff),
});
const slots = z.object({
  timezone,
  startsOn: z.string(),
  days: z.number(),
  slots: z.array(z.object({ startAt: z.string(), endAt: z.string() })),
  scheduledSlots: z.array(
    z.object({
      startAt: z.iso.datetime(),
      endAt: z.iso.datetime(),
      status: z.enum(SLOT_STATUSES),
    }),
  ),
});
const profile = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(USER_ROLES),
  phone: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  patientProfile: z
    .object({
      dateOfBirth: z.string().nullable(),
      gender: z.string().nullable(),
      bloodGroup: z.string().nullable(),
      address: z.string().nullable(),
      emergencyContactName: z.string().nullable(),
      emergencyContactPhone: z.string().nullable(),
    })
    .nullable(),
  doctorProfile: doctor
    .pick({
      id: true,
      qualification: true,
      experienceYears: true,
      biography: true,
      consultationFee: true,
      specialization: true,
    })
    .nullable(),
});
const count = z.number().int().nonnegative();
const overview = z.object({
  activeDoctors: count,
  patients: count,
  specializations: count,
  upcomingAppointments: count,
});

export type DirectoryFilters = {
  page?: number;
  limit?: number;
  search?: string;
  specialization?: string;
  available?: boolean;
};
export type DoctorInput = {
  name: string;
  email: string;
  password: string;
  phone: string | null;
  specializationId: string;
  qualification: string;
  experienceYears: number;
  biography: string;
  consultationFee: string;
  consultationDuration: number;
};
export type DoctorPatch = Partial<
  Omit<DoctorInput, 'email' | 'password'> & {
    isActive: boolean;
    isAvailable: boolean;
  }
>;
export type ProfileInput = {
  name?: string;
  phone?: string | null;
  patientProfile?: NonNullable<z.infer<typeof profile>['patientProfile']>;
  doctorProfile?: Pick<
    NonNullable<z.infer<typeof profile>['doctorProfile']>,
    'qualification' | 'experienceYears' | 'biography'
  >;
};

function paged<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    page: count,
    limit: count,
    total: count,
  });
}

function uri(id: string) {
  return encodeURIComponent(id);
}

export const clinicApi = {
  async settings(signal?: AbortSignal) {
    return z
      .object({ timezone: z.string() })
      .parse(
        (await apiClient.get<unknown>('/clinic/settings', { signal })).data,
      );
  },
  async specializations(signal?: AbortSignal) {
    return z
      .array(specialization)
      .parse(
        (await apiClient.get<unknown>('/specializations', { signal })).data,
      );
  },
  async doctorList(filters: DirectoryFilters, signal?: AbortSignal) {
    return paged(doctor).parse(
      (await apiClient.get<unknown>('/doctors', { params: filters, signal }))
        .data,
    );
  },
  async doctor(id: string, signal?: AbortSignal) {
    return doctor.parse(
      (await apiClient.get<unknown>('/doctors/' + uri(id), { signal })).data,
    );
  },
  async slots(id: string, from: string | undefined, signal?: AbortSignal) {
    return slots.parse(
      (
        await apiClient.get<unknown>('/doctors/' + uri(id) + '/slots', {
          signal,
          params: { from, days: 7 },
        })
      ).data,
    );
  },
  async profile(signal?: AbortSignal) {
    return profile.parse(
      (await secureClient.get<unknown>('/users/me', { signal })).data,
    );
  },
  async updateProfile(input: ProfileInput) {
    return profile.parse(
      (await secureClient.patch<unknown>('/users/me', input)).data,
    );
  },
  async uploadAvatar(file: File) {
    const data = new FormData();
    data.append('photo', file);
    return profile.parse(
      (await secureClient.post<unknown>('/users/me/avatar', data)).data,
    );
  },
  async removeAvatar() {
    return profile.parse(
      (await secureClient.delete<unknown>('/users/me/avatar')).data,
    );
  },
  async schedule(signal?: AbortSignal) {
    return schedule.parse(
      (await secureClient.get<unknown>('/schedule', { signal })).data,
    );
  },
  async updateSchedule(input: {
    consultationDuration: number;
    isAvailable: boolean;
  }) {
    await secureClient.patch('/schedule', input);
  },
  async savePeriod(input: Omit<z.infer<typeof period>, 'id'>, id?: string) {
    if (id) await secureClient.patch('/schedule/periods/' + uri(id), input);
    else await secureClient.post('/schedule/periods', input);
  },
  async deletePeriod(id: string) {
    await secureClient.delete('/schedule/periods/' + uri(id));
  },
  async saveTimeOff(input: Omit<z.infer<typeof timeOff>, 'id'>, id?: string) {
    if (id) await secureClient.patch('/schedule/time-off/' + uri(id), input);
    else await secureClient.post('/schedule/time-off', input);
  },
  async deleteTimeOff(id: string) {
    await secureClient.delete('/schedule/time-off/' + uri(id));
  },
  async overview(signal?: AbortSignal) {
    return overview.parse(
      (await secureClient.get<unknown>('/admin/overview', { signal })).data,
    );
  },
  async adminDoctors(filters: DirectoryFilters, signal?: AbortSignal) {
    return paged(adminDoctor).parse(
      (
        await secureClient.get<unknown>('/admin/doctors', {
          params: filters,
          signal,
        })
      ).data,
    );
  },
  async createDoctor(input: DoctorInput) {
    return adminDoctor.parse(
      (await secureClient.post<unknown>('/admin/doctors', input)).data,
    );
  },
  async updateDoctor(id: string, input: DoctorPatch) {
    return adminDoctor.parse(
      (await secureClient.patch<unknown>('/admin/doctors/' + uri(id), input))
        .data,
    );
  },
  async saveSpecialization(
    input: Omit<z.infer<typeof specialization>, 'id'>,
    id?: string,
  ) {
    if (id) await secureClient.patch('/specializations/' + uri(id), input);
    else await secureClient.post('/specializations', input);
  },
  async deleteSpecialization(id: string) {
    await secureClient.delete('/specializations/' + uri(id));
  },
};

export const CLINIC_KEYS = {
  specializations: ['specializations'] as const,
  doctors: ['doctor-directory'] as const,
  adminDoctors: ['admin-doctors'] as const,
  profile: ['self-profile'] as const,
  schedule: ['doctor-schedule'] as const,
  slots: ['doctor-slots'] as const,
  overview: ['admin-overview'] as const,
};
