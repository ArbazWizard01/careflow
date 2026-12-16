'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { SelfProfile } from '@careflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { ProfilePhoto } from './profile-photo';
import {
  ContentLoading,
  MutationError,
  RequestProblem,
  SectionHeading,
} from '@/components/shared/feedback';
import {
  ChoiceField,
  CalendarField,
  clinicDay,
} from '@/components/shared/clinic-fields';
import { FIELD_CLASS, TextField } from '@/components/shared/form-fields';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-provider';
import { CLINIC_KEYS, clinicApi, type ProfileInput } from '@/services/clinic';
import { isTemporaryRequestError } from '@/types/api-error';

const EARLIEST_BIRTH_DATE = '1900-01-01';

function parseBirthDate(value: string) {
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!parts) return;
  const [, day, month, year] = parts;
  const iso = `${year}-${month}-${day}`;
  return z.iso.date().safeParse(iso).success ? iso : undefined;
}

function displayBirthDate(iso: string) {
  return iso.split('-').reverse().join('/');
}

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(120),
  phone: z.string().trim().max(32),
  dateOfBirth: z
    .string()
    .trim()
    .transform((value, context) => {
      if (!value) return null;
      const date = parseBirthDate(value);
      const message = !date
        ? 'Enter a valid date in DD/MM/YYYY format.'
        : date > clinicDay('UTC')
          ? 'Date of birth cannot be in the future.'
          : date < EARLIEST_BIRTH_DATE
            ? 'Enter a date from 1900 onward.'
            : undefined;
      if (message) {
        context.issues.push({ code: 'custom', input: value, message });
        return z.NEVER;
      }
      return date;
    }),
  gender: z.string().trim().max(40),
  bloodGroup: z.string(),
  address: z.string().trim().max(500),
  emergencyContactName: z.string().trim().max(120),
  emergencyContactPhone: z.string().trim().max(32),
  qualification: z.string().trim().max(200),
  experienceYears: z.string(),
  biography: z.string().trim().max(4000),
});

function defaults(data: SelfProfile) {
  const { patientProfile, doctorProfile } = data;
  return {
    name: data.name,
    phone: data.phone ?? '',
    dateOfBirth: displayBirthDate(patientProfile?.dateOfBirth ?? ''),
    gender: patientProfile?.gender ?? '',
    bloodGroup: patientProfile?.bloodGroup ?? '',
    address: patientProfile?.address ?? '',
    emergencyContactName: patientProfile?.emergencyContactName ?? '',
    emergencyContactPhone: patientProfile?.emergencyContactPhone ?? '',
    qualification: doctorProfile?.qualification ?? '',
    experienceYears: doctorProfile ? String(doctorProfile.experienceYears) : '',
    biography: doctorProfile?.biography ?? '',
  };
}

function ProfileForm({ profile }: { profile: SelfProfile }) {
  const { updateUser } = useAuth();
  const client = useQueryClient();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: defaults(profile),
  });
  const { errors } = form.formState;
  const mutation = useMutation({
    mutationFn: clinicApi.updateProfile,
    onSuccess: (updated) => {
      const { id, name, email, role, phone, avatarUrl } = updated;
      if (!updateUser({ id, name, email, role, phone, avatarUrl })) return;
      client.setQueryData(CLINIC_KEYS.profile, updated);
      void client.invalidateQueries({ queryKey: CLINIC_KEYS.doctors });
      form.reset(defaults(updated));
      toast.success('Profile updated');
    },
  });

  function submit(values: z.output<typeof schema>) {
    const input: ProfileInput = {
      name: values.name,
      phone: values.phone || null,
    };
    if (profile.patientProfile) {
      input.patientProfile = {
        dateOfBirth: values.dateOfBirth ?? null,
        gender: values.gender || null,
        bloodGroup: values.bloodGroup || null,
        address: values.address || null,
        emergencyContactName: values.emergencyContactName || null,
        emergencyContactPhone: values.emergencyContactPhone || null,
      };
    }
    if (profile.doctorProfile) {
      const years = Number(values.experienceYears);
      if (
        !values.qualification ||
        !values.experienceYears ||
        !Number.isInteger(years) ||
        years < 0 ||
        years > 80
      ) {
        if (!values.qualification)
          form.setError('qualification', {
            message: 'Enter your qualification.',
          });
        if (
          !values.experienceYears ||
          !Number.isInteger(years) ||
          years < 0 ||
          years > 80
        )
          form.setError('experienceYears', {
            message: 'Enter a whole number from 0 to 80.',
          });
        return;
      }
      input.doctorProfile = {
        qualification: values.qualification,
        experienceYears: years,
        biography: values.biography,
      };
    }
    mutation.mutate(input);
  }

  return (
    <form
      className="max-w-3xl space-y-5"
      onSubmit={form.handleSubmit(submit)}
      noValidate
    >
      <section className="rounded-xl border bg-card p-5">
        <div className="mb-5 flex items-center gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold">Account details</h2>
            <p className="break-all text-sm text-muted-foreground">
              {profile.email}
            </p>
          </div>
        </div>
        <ProfilePhoto profile={profile} />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextField
            id="profile-name"
            label="Name"
            error={errors.name?.message}
            {...form.register('name')}
          />
          <TextField
            id="profile-phone"
            label="Phone"
            type="tel"
            error={errors.phone?.message}
            {...form.register('phone')}
          />
        </div>
      </section>
      {profile.patientProfile && (
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-5 font-semibold">Patient information</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Controller
              name="dateOfBirth"
              control={form.control}
              render={({ field }) => {
                const date = parseBirthDate(field.value.trim());
                const today = clinicDay('UTC');
                const selected =
                  date && date >= EARLIEST_BIRTH_DATE && date <= today
                    ? date
                    : '';

                return (
                  <CalendarField
                    id="profile-dob"
                    label="Date of birth"
                    value={selected}
                    onChange={(iso) => field.onChange(displayBirthDate(iso))}
                    min={EARLIEST_BIRTH_DATE}
                    max={today}
                    error={errors.dateOfBirth?.message}
                    dateInput={field}
                  />
                );
              }}
            />
            <TextField
              id="profile-gender"
              label="Gender"
              error={errors.gender?.message}
              {...form.register('gender')}
            />
            <Controller
              name="bloodGroup"
              control={form.control}
              render={({ field }) => (
                <ChoiceField
                  id="profile-blood"
                  label="Blood group"
                  value={field.value}
                  onChange={field.onChange}
                  options={[
                    { value: '', label: 'Prefer not to say' },
                    ...['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(
                      (value) => ({ value, label: value }),
                    ),
                  ]}
                />
              )}
            />
            <TextField
              id="profile-address"
              label="Address"
              error={errors.address?.message}
              {...form.register('address')}
            />
            <TextField
              id="profile-contact-name"
              label="Emergency contact name"
              error={errors.emergencyContactName?.message}
              {...form.register('emergencyContactName')}
            />
            <TextField
              id="profile-contact-phone"
              label="Emergency contact phone"
              type="tel"
              error={errors.emergencyContactPhone?.message}
              {...form.register('emergencyContactPhone')}
            />
          </div>
        </section>
      )}
      {profile.doctorProfile && (
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-2 font-semibold">Professional profile</h2>
          <p className="mb-5 text-sm text-muted-foreground">
            Specialization · {profile.doctorProfile.specialization.name}
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <TextField
              id="profile-qualification"
              label="Qualification"
              error={errors.qualification?.message}
              {...form.register('qualification')}
            />
            <TextField
              id="profile-experience"
              label="Years of experience"
              type="number"
              min={0}
              max={80}
              error={errors.experienceYears?.message}
              {...form.register('experienceYears')}
            />
            <div className="space-y-2 sm:col-span-2">
              <label
                className="block text-sm font-medium"
                htmlFor="profile-bio"
              >
                Biography
              </label>
              <textarea
                id="profile-bio"
                rows={5}
                className={FIELD_CLASS}
                aria-invalid={Boolean(errors.biography)}
                {...form.register('biography')}
              />
              {errors.biography && (
                <p className="text-xs text-destructive">
                  {errors.biography.message}
                </p>
              )}
            </div>
          </div>
        </section>
      )}
      <MutationError error={mutation.error} />
      <Button type="submit" disabled={mutation.isPending}>
        <Save aria-hidden /> {mutation.isPending ? 'Saving…' : 'Save profile'}
      </Button>
    </form>
  );
}

export function ProfilePage() {
  const profile = useQuery({
    queryKey: CLINIC_KEYS.profile,
    queryFn: ({ signal }) => clinicApi.profile(signal),
  });
  const canShowForm =
    profile.data &&
    (!profile.isError || isTemporaryRequestError(profile.error));
  return (
    <>
      <SectionHeading
        title="Profile"
        illustration="profile"
        description="Manage your information for this CareFlow account."
      />
      {profile.isPending ? <ContentLoading /> : null}
      {profile.isError && (
        <RequestProblem
          error={profile.error}
          retry={() => {
            void profile.refetch();
          }}
        />
      )}
      {canShowForm && (
        <ProfileForm key={profile.data.id} profile={profile.data} />
      )}
    </>
  );
}
