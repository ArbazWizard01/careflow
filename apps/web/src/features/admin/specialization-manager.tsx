'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Specialization } from '@careflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { ConfirmAction } from '@/components/shared/confirm-action';
import {
  ContentLoading,
  EmptyState,
  MutationError,
  RequestProblem,
  SectionHeading,
} from '@/components/shared/feedback';
import { FIELD_CLASS, TextField } from '@/components/shared/form-fields';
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
import { CLINIC_KEYS, clinicApi } from '@/services/clinic';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter a name.').max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Use lowercase words separated by hyphens.',
    ),
  description: z.string().trim().max(2000),
});

function SpecializationForm({
  value,
  done,
}: {
  value?: Specialization;
  done: () => void;
}) {
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: value?.name ?? '',
      slug: value?.slug ?? '',
      description: value?.description ?? '',
    },
  });
  const mutation = useMutation({
    mutationFn: (values: z.output<typeof schema>) =>
      clinicApi.saveSpecialization(
        { ...values, description: values.description || null },
        value?.id,
      ),
    onSuccess: done,
  });
  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      noValidate
    >
      <TextField
        id="specialization-name"
        label="Name"
        error={form.formState.errors.name?.message}
        {...form.register('name')}
      />
      <TextField
        id="specialization-slug"
        label="Slug"
        placeholder="general-medicine"
        error={form.formState.errors.slug?.message}
        {...form.register('slug')}
      />
      <div className="space-y-2">
        <label
          className="block text-sm font-medium"
          htmlFor="specialization-description"
        >
          Description (optional)
        </label>
        <textarea
          id="specialization-description"
          rows={3}
          className={FIELD_CLASS}
          aria-invalid={Boolean(form.formState.errors.description)}
          {...form.register('description')}
        />
        {form.formState.errors.description && (
          <p className="text-xs text-destructive">
            {form.formState.errors.description.message}
          </p>
        )}
      </div>
      <MutationError error={mutation.error} />
      <DialogFooter>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Save specialization'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SpecializationManager() {
  const client = useQueryClient();
  const [editor, setEditor] = useState<'create' | Specialization>();
  const list = useQuery({
    queryKey: CLINIC_KEYS.specializations,
    queryFn: ({ signal }) => clinicApi.specializations(signal),
  });

  function updated(message: string) {
    for (const queryKey of [
      CLINIC_KEYS.specializations,
      CLINIC_KEYS.doctors,
      CLINIC_KEYS.adminDoctors,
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
        title="Specializations"
        illustration="clinic"
        description="Manage the specialties patients can use to find a doctor."
        action={
          <Button onClick={() => setEditor('create')}>
            <Plus aria-hidden /> Add specialization
          </Button>
        }
      />
      {list.isPending ? (
        <ContentLoading />
      ) : list.isError ? (
        <RequestProblem
          error={list.error}
          retry={() => {
            void list.refetch();
          }}
        />
      ) : list.data.length === 0 ? (
        <EmptyState title="No specializations yet">
          Create your first specialization to organize the directory.
        </EmptyState>
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">
                  Description
                </TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="max-w-44 whitespace-normal sm:max-w-64">
                    <span className="block break-words font-medium">
                      {item.name}
                    </span>
                    <span className="block break-all text-xs text-muted-foreground">
                      {item.slug}
                    </span>
                  </TableCell>
                  <TableCell className="hidden max-w-xs whitespace-normal break-words text-muted-foreground sm:table-cell">
                    {item.description || '—'}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={'Edit ' + item.name}
                        onClick={() => setEditor(item)}
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <ConfirmAction
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={'Delete ' + item.name}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        }
                        title={'Delete ' + item.name + '?'}
                        description="A specialization can be deleted after all assigned doctors have been reassigned."
                        confirmLabel="Delete"
                        action={() => clinicApi.deleteSpecialization(item.id)}
                        onSuccess={() => updated('Specialization deleted')}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <Dialog
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) setEditor(undefined);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editor === 'create'
                ? 'Add specialization'
                : 'Edit specialization'}
            </DialogTitle>
            <DialogDescription>
              The name appears in the public doctor directory.
            </DialogDescription>
          </DialogHeader>
          <SpecializationForm
            value={editor === 'create' ? undefined : editor}
            done={() => updated('Specialization saved')}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
