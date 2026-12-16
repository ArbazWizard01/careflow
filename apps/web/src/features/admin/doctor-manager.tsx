'use client';
import { DEMO_PASSWORD_MIN_LENGTH, isBcryptPassword } from '@careflow/shared';

import { zodResolver } from '@hookform/resolvers/zod';
import type { AdminDoctor, Specialization } from '@careflow/shared';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Pencil, Plus, Power } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { AccountAvatar } from '@/components/layouts/dashboard-shell';
import { ConfirmAction } from '@/components/shared/confirm-action';
import {
  ContentLoading,
  EmptyState,
  MutationError,
  RequestProblem,
  SectionHeading,
} from '@/components/shared/feedback';
import { ChoiceField } from '@/components/shared/clinic-fields';
import { FIELD_CLASS, TextField } from '@/components/shared/form-fields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Pagination } from '@/features/doctors/doctor-directory';
import { formatFee } from '@/lib/clinic-format';
import { CLINIC_KEYS, clinicApi } from '@/services/clinic';

function DoctorForm({
  doctor,
  options,
  done,
}: {
  doctor?: AdminDoctor;
  options: Specialization[];
  done: () => void;
}) {
  const schema = z.object({
    name: z.string().trim().min(2, 'Enter the doctor’s name.').max(120),
    email: doctor ? z.string() : z.email({ error: 'Enter a valid email.' }),
    password: doctor
      ? z.string()
      : z
          .string()
          .refine(
            (value) => Array.from(value).length >= DEMO_PASSWORD_MIN_LENGTH,
            'Use at least 8 characters.',
          )
          .refine(isBcryptPassword, 'Use at most 72 UTF-8 bytes.'),
    phone: z.string().trim().max(32),
    specializationId: z.uuid({ error: 'Select a specialization.' }),
    qualification: z.string().trim().min(1, 'Enter a qualification.').max(200),
    experienceYears: z.number().int().min(0).max(80),
    biography: z.string().trim().max(4000),
    consultationFee: z
      .string()
      .trim()
      .regex(
        /^\d{1,8}(?:\.\d{1,2})?$/,
        'Enter a valid fee with up to two decimal places.',
      ),
    consultationDuration: z.number().int().min(5).max(180),
    isAvailable: z.boolean(),
  });
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: doctor?.name ?? '',
      email: doctor?.email ?? '',
      password: '',
      phone: doctor?.phone ?? '',
      specializationId: doctor?.specialization.id ?? '',
      qualification: doctor?.qualification ?? '',
      experienceYears: doctor?.experienceYears ?? 0,
      biography: doctor?.biography ?? '',
      consultationFee: doctor?.consultationFee ?? '',
      consultationDuration: doctor?.consultationDuration ?? 30,
      isAvailable: doctor?.isAvailable ?? true,
    },
  });
  const { errors } = form.formState;
  const mutation = useMutation({
    mutationFn: (values: z.output<typeof schema>) => {
      const { email, password, isAvailable, ...fields } = values;
      const input = { ...fields, phone: fields.phone || null };
      return doctor
        ? clinicApi.updateDoctor(doctor.id, { ...input, isAvailable })
        : clinicApi.createDoctor({ ...input, email, password });
    },
    onSuccess: done,
  });

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      noValidate
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id="admin-doctor-name"
          label="Full name"
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          id="admin-doctor-phone"
          label="Phone (optional)"
          type="tel"
          error={errors.phone?.message}
          {...form.register('phone')}
        />
        {!doctor && (
          <>
            <TextField
              id="admin-doctor-email"
              label="Email"
              type="email"
              error={errors.email?.message}
              {...form.register('email')}
            />
            <TextField
              id="admin-doctor-password"
              label="Initial password"
              type="password"
              autoComplete="new-password"
              error={errors.password?.message}
              {...form.register('password')}
            />
          </>
        )}
        <TextField
          id="admin-doctor-qualification"
          label="Qualification"
          error={errors.qualification?.message}
          {...form.register('qualification')}
        />
        <Controller
          name="specializationId"
          control={form.control}
          render={({ field }) => (
            <ChoiceField
              id="admin-doctor-specialization"
              label="Specialization"
              value={field.value}
              error={errors.specializationId?.message}
              onChange={field.onChange}
              options={[
                { value: '', label: 'Select a specialization' },
                ...options.map(({ id, name }) => ({ value: id, label: name })),
              ]}
            />
          )}
        />
        <TextField
          id="admin-doctor-experience"
          label="Years of experience"
          type="number"
          min={0}
          max={80}
          error={errors.experienceYears?.message}
          {...form.register('experienceYears', { valueAsNumber: true })}
        />
        <TextField
          id="admin-doctor-fee"
          label="Consultation fee (INR)"
          inputMode="decimal"
          error={errors.consultationFee?.message}
          {...form.register('consultationFee')}
        />
        <TextField
          id="admin-doctor-duration"
          label="Duration (minutes)"
          type="number"
          min={5}
          max={180}
          error={errors.consultationDuration?.message}
          {...form.register('consultationDuration', { valueAsNumber: true })}
        />
        {doctor && (
          <label className="flex min-h-9 items-center gap-2 self-end text-sm">
            <input type="checkbox" {...form.register('isAvailable')} />{' '}
            Accepting appointments
          </label>
        )}
      </div>
      <div className="space-y-2">
        <label className="block text-sm font-medium" htmlFor="admin-doctor-bio">
          Biography
        </label>
        <textarea
          id="admin-doctor-bio"
          rows={3}
          className={FIELD_CLASS}
          aria-invalid={Boolean(errors.biography)}
          {...form.register('biography')}
        />
        {errors.biography && (
          <p className="text-xs text-destructive">{errors.biography.message}</p>
        )}
      </div>
      <MutationError error={mutation.error} />
      <DialogFooter>
        <Button
          type="submit"
          disabled={mutation.isPending || options.length === 0}
        >
          {mutation.isPending
            ? 'Saving…'
            : doctor
              ? 'Save changes'
              : 'Create doctor'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DoctorManager() {
  const client = useQueryClient();
  const [editor, setEditor] = useState<'create' | AdminDoctor>();
  const [filters, setFilters] = useState({ search: '', page: 1 });
  const deferred = useDeferredValue(filters);
  const doctors = useQuery({
    queryKey: [...CLINIC_KEYS.adminDoctors, deferred],
    queryFn: ({ signal }) => clinicApi.adminDoctors(deferred, signal),
    placeholderData: keepPreviousData,
  });
  const options = useQuery({
    queryKey: CLINIC_KEYS.specializations,
    queryFn: ({ signal }) => clinicApi.specializations(signal),
    enabled: Boolean(editor),
  });

  function updated(message: string) {
    for (const queryKey of [
      CLINIC_KEYS.adminDoctors,
      CLINIC_KEYS.doctors,
      CLINIC_KEYS.slots,
      CLINIC_KEYS.overview,
    ]) {
      void client.invalidateQueries({ queryKey });
    }
    toast.success(message);
    setEditor(undefined);
  }

  return (
    <>
      <SectionHeading
        title="Doctors"
        illustration="team"
        description="Manage clinician accounts and their public directory information."
        action={
          <Button onClick={() => setEditor('create')}>
            <Plus aria-hidden /> Add doctor
          </Button>
        }
      />
      <div className="mb-4 max-w-sm">
        <TextField
          id="admin-doctor-search"
          label="Search by name"
          value={filters.search}
          onChange={(event) =>
            setFilters({ search: event.target.value, page: 1 })
          }
        />
      </div>
      {doctors.isPending ? (
        <ContentLoading />
      ) : doctors.isError ? (
        <RequestProblem
          error={doctors.error}
          retry={() => {
            void doctors.refetch();
          }}
        />
      ) : doctors.data.items.length === 0 ? (
        <EmptyState
          title={
            filters.search
              ? 'No doctors match your search'
              : 'No doctors have been added'
          }
        />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Doctor</TableHead>
                <TableHead className="hidden md:table-cell">
                  Specialization
                </TableHead>
                <TableHead className="hidden lg:table-cell">Fee</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {doctors.data.items.map((doctor) => (
                <TableRow key={doctor.id}>
                  <TableCell className="max-w-44 whitespace-normal sm:max-w-72">
                    <div className="flex items-center gap-2">
                      <span className="hidden sm:block">
                        <AccountAvatar {...doctor} />
                      </span>
                      <div className="min-w-0">
                        <div className="break-words font-medium">
                          {doctor.name}
                        </div>
                        <div className="hidden truncate text-xs text-muted-foreground sm:block">
                          {doctor.email}
                        </div>
                        <div className="break-words text-xs text-muted-foreground md:hidden">
                          {doctor.specialization.name}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {doctor.specialization.name}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {formatFee(doctor.consultationFee)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={doctor.isActive ? 'secondary' : 'outline'}>
                      {doctor.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={'Edit ' + doctor.name}
                        onClick={() => setEditor(doctor)}
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <ConfirmAction
                        trigger={
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={
                              (doctor.isActive ? 'Deactivate ' : 'Activate ') +
                              doctor.name
                            }
                          >
                            <Power aria-hidden />
                          </Button>
                        }
                        title={
                          doctor.isActive
                            ? 'Deactivate this doctor?'
                            : 'Activate this doctor?'
                        }
                        description={
                          doctor.isActive
                            ? 'The doctor will lose dashboard access and disappear from discovery. Appointment history stays available to authorized users.'
                            : 'The doctor can sign in and will appear in discovery again.'
                        }
                        confirmLabel={
                          doctor.isActive ? 'Deactivate' : 'Activate'
                        }
                        destructive={doctor.isActive}
                        action={() =>
                          clinicApi.updateDoctor(doctor.id, {
                            isActive: !doctor.isActive,
                          })
                        }
                        onSuccess={() =>
                          updated(
                            doctor.isActive
                              ? 'Doctor deactivated'
                              : 'Doctor activated',
                          )
                        }
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {doctors.data && (
        <Pagination
          {...doctors.data}
          busy={doctors.isFetching}
          onPage={(page) => setFilters({ ...filters, page })}
        />
      )}
      <Dialog
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) setEditor(undefined);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editor === 'create' ? 'Add doctor' : 'Edit doctor'}
            </DialogTitle>
            <DialogDescription>
              {editor === 'create'
                ? 'Create a clinician account and directory profile.'
                : 'Update professional details and the assigned specialization.'}
            </DialogDescription>
          </DialogHeader>
          {options.isPending ? (
            <ContentLoading />
          ) : options.isError ? (
            <RequestProblem
              error={options.error}
              retry={() => {
                void options.refetch();
              }}
            />
          ) : options.data.length === 0 ? (
            <EmptyState title="Create a specialization first">
              A doctor profile needs an assigned specialization.
            </EmptyState>
          ) : (
            <DoctorForm
              doctor={editor === 'create' ? undefined : editor}
              options={options.data}
              done={() =>
                updated(
                  editor === 'create' ? 'Doctor created' : 'Doctor updated',
                )
              }
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
