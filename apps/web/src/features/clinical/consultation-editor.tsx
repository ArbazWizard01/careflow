'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Consultation, ConsultationDraft } from '@careflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, LockKeyhole, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { ConfirmAction } from '@/components/shared/confirm-action';
import { MutationError } from '@/components/shared/feedback';
import { CalendarField } from '@/components/shared/clinic-fields';
import { FIELD_CLASS, TextField } from '@/components/shared/form-fields';
import { Button } from '@/components/ui/button';
import { clinicalApi } from '@/services/clinical';
import { invalidateClinical } from '@/features/appointments/invalidate-clinical';

const medication = z.object({
  medicationName: z.string().trim().min(1, 'Enter a medication name.').max(200),
  dosage: z.string().trim().min(1, 'Enter a dose.').max(120),
  frequency: z.string().trim().min(1, 'Enter a frequency.').max(120),
  duration: z.string().trim().min(1, 'Enter a duration.').max(120),
  instructions: z.string().trim().max(500),
});

const schema = z.object({
  symptoms: z.string().trim().max(4000),
  diagnosis: z.string().trim().max(4000),
  treatmentPlan: z.string().trim().max(5000),
  clinicalNotes: z.string().trim().max(5000),
  followUpDate: z.union([z.literal(''), z.iso.date()]),
  instructions: z.string().trim().max(1000),
  items: z.array(medication).max(20),
});

function values(data: Consultation | null) {
  return {
    symptoms: data?.symptoms ?? '',
    diagnosis: data?.diagnosis ?? '',
    treatmentPlan: data?.treatmentPlan ?? '',
    clinicalNotes: data?.clinicalNotes ?? '',
    followUpDate: data?.followUpDate ?? '',
    instructions: data?.prescription?.instructions ?? '',
    items:
      data?.prescription?.items.map((item) => ({
        ...item,
        instructions: item.instructions ?? '',
      })) ?? [],
  };
}

function useDraftWarning(armed: boolean) {
  useEffect(() => {
    if (!armed) return;
    const message =
      'Leave this consultation? Unsaved draft changes will be lost.';
    function warnOnUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    function warnOnLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (
        link &&
        (!link.target || link.target === '_self') &&
        !link.hasAttribute('download') &&
        link.origin === location.origin &&
        link.pathname !== location.pathname &&
        !window.confirm(message)
      )
        event.preventDefault();
    }
    const navigation = (window as Window & { navigation?: EventTarget })
      .navigation;
    function warnOnHistory(event: Event) {
      const move = event as Event & {
        navigationType?: string;
        destination?: { sameDocument?: boolean };
      };
      if (
        event.cancelable &&
        move.navigationType === 'traverse' &&
        move.destination?.sameDocument &&
        !window.confirm(message)
      )
        event.preventDefault();
    }
    window.addEventListener('beforeunload', warnOnUnload);
    document.addEventListener('click', warnOnLink, true);
    navigation?.addEventListener('navigate', warnOnHistory);
    return () => {
      window.removeEventListener('beforeunload', warnOnUnload);
      document.removeEventListener('click', warnOnLink, true);
      navigation?.removeEventListener('navigate', warnOnHistory);
    };
  }, [armed]);
}

export function ConsultationEditor({
  id,
  draft,
  canCompleteNow,
  completionOpensAt,
}: {
  id: string;
  draft: Consultation | null;
  canCompleteNow: boolean;
  completionOpensAt: string;
}) {
  const client = useQueryClient();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: values(draft),
  });
  const { fields, append, remove } = useFieldArray({
    name: 'items',
    control: form.control,
  });
  const { errors, isDirty } = form.formState;
  const submitting = useRef(false);
  const saved = useMutation({
    mutationFn: (input: ConsultationDraft) =>
      clinicalApi.saveConsultation(id, input),
    onSuccess: (result) => {
      form.reset(values(result));
      toast.success('Draft saved');
      void invalidateClinical(client);
    },
    onSettled: () => {
      submitting.current = false;
    },
  });
  useDraftWarning(isDirty || saved.isPending);

  function submit(input: z.output<typeof schema>) {
    if (submitting.current) return;
    submitting.current = true;
    saved.mutate({
      symptoms: input.symptoms,
      diagnosis: input.diagnosis,
      treatmentPlan: input.treatmentPlan || null,
      clinicalNotes: input.clinicalNotes || null,
      followUpDate: input.followUpDate || null,
      prescription: input.items.length
        ? {
            instructions: input.instructions || null,
            items: input.items.map((item) => ({
              ...item,
              instructions: item.instructions || null,
            })),
          }
        : null,
    });
  }

  const current = saved.data ?? draft;
  const canComplete = Boolean(
    current?.symptoms.trim() && current?.diagnosis.trim(),
  );
  return (
    <form
      onSubmit={(event) => void form.handleSubmit(submit)(event)}
      noValidate
    >
      <fieldset disabled={saved.isPending} className="min-w-0 space-y-3">
        <section className="rounded-xl border bg-card p-4">
          <h2 className="text-lg font-semibold">Consultation draft</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            The patient can see this summary after completion.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {(
              [
                [
                  'symptoms',
                  'Symptoms',
                  'Summarize the symptoms discussed.',
                  4000,
                ],
                ['diagnosis', 'Diagnosis', 'Record your assessment.', 4000],
                [
                  'treatmentPlan',
                  'Treatment plan',
                  'Record the agreed plan and next steps.',
                  5000,
                ],
              ] as const
            ).map(([key, label, placeholder, maxLength]) => (
              <div
                key={key}
                className={
                  key === 'treatmentPlan'
                    ? 'space-y-1.5 sm:col-span-2'
                    : 'space-y-1.5'
                }
              >
                <label
                  className="block text-sm font-medium"
                  htmlFor={'consultation-' + key}
                >
                  {label}
                </label>
                <textarea
                  id={'consultation-' + key}
                  rows={2}
                  placeholder={placeholder}
                  maxLength={maxLength}
                  className={FIELD_CLASS}
                  aria-invalid={Boolean(errors[key])}
                  aria-describedby={
                    errors[key] ? 'consultation-error-' + key : undefined
                  }
                  {...form.register(key)}
                />
                {errors[key] && (
                  <p
                    id={'consultation-error-' + key}
                    className="text-xs text-destructive"
                  >
                    {errors[key].message}
                  </p>
                )}
              </div>
            ))}
            <Controller
              name="followUpDate"
              control={form.control}
              render={({ field }) => (
                <CalendarField
                  id="consultation-follow-up"
                  label="Follow-up date (optional)"
                  value={field.value}
                  disabled={saved.isPending}
                  error={errors.followUpDate?.message}
                  onChange={field.onChange}
                />
              )}
            />
          </div>
        </section>

        <section className="space-y-2 rounded-xl border bg-card p-4">
          <label
            htmlFor="consultation-clinicalNotes"
            className="flex items-center gap-2 font-semibold"
          >
            <LockKeyhole className="size-4 text-primary" aria-hidden /> Private
            clinical notes
          </label>
          <p id="private-notes-help" className="text-xs text-muted-foreground">
            Visible to the assigned doctor only.
          </p>
          <textarea
            id="consultation-clinicalNotes"
            rows={2}
            maxLength={5000}
            className={FIELD_CLASS}
            placeholder="Record observations for your own reference."
            aria-describedby={
              errors.clinicalNotes
                ? 'private-notes-help private-notes-error'
                : 'private-notes-help'
            }
            aria-invalid={Boolean(errors.clinicalNotes)}
            {...form.register('clinicalNotes')}
          />
          {errors.clinicalNotes && (
            <p id="private-notes-error" className="text-xs text-destructive">
              {errors.clinicalNotes.message}
            </p>
          )}
        </section>

        <section className="rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Prescription draft</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Enter fictional medications only. Review the items before
                completing the appointment.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saved.isPending || fields.length >= 20}
              onClick={() =>
                append({
                  medicationName: '',
                  dosage: '',
                  frequency: '',
                  duration: '',
                  instructions: '',
                })
              }
            >
              <Plus aria-hidden /> Add medication
            </Button>
          </div>
          <div className="mt-2 space-y-3">
            {!fields.length && (
              <p className="text-xs text-muted-foreground">
                No medications added.
              </p>
            )}
            {fields.map((field, index) => (
              <fieldset
                key={field.id}
                className="rounded-lg border bg-background p-3"
              >
                <legend className="px-1 text-sm font-medium">
                  Medication {index + 1}
                </legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {(
                    [
                      ['medicationName', 'Medication name'],
                      ['dosage', 'Dosage'],
                      ['frequency', 'Frequency'],
                      ['duration', 'Duration'],
                    ] as const
                  ).map(([key, label]) => (
                    <TextField
                      key={key}
                      id={'medication-' + index + '-' + key}
                      label={label}
                      error={errors.items?.[index]?.[key]?.message}
                      {...form.register(`items.${index}.${key}` as const)}
                    />
                  ))}
                  <TextField
                    id={'medication-' + index + '-instructions'}
                    label="Instructions (optional)"
                    error={errors.items?.[index]?.instructions?.message}
                    className="sm:col-span-2 lg:col-span-3"
                    {...form.register(`items.${index}.instructions` as const)}
                  />
                  <Button
                    className="self-end justify-self-start"
                    size="sm"
                    type="button"
                    variant="outline"
                    disabled={saved.isPending}
                    aria-label={'Remove medication ' + (index + 1)}
                    onClick={() => remove(index)}
                  >
                    <Trash2 aria-hidden /> Remove
                  </Button>
                </div>
              </fieldset>
            ))}
            {fields.length > 0 && (
              <TextField
                id="prescription-instructions"
                label="Prescription instructions (optional)"
                error={errors.instructions?.message}
                {...form.register('instructions')}
              />
            )}
          </div>
        </section>

        <MutationError error={saved.error} />
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
          <Button
            type="submit"
            variant="outline"
            className="cursor-pointer"
            disabled={saved.isPending}
          >
            <Save aria-hidden />
            {saved.isPending ? 'Saving…' : 'Save draft'}
          </Button>
          <ConfirmAction
            trigger={
              <Button
                type="button"
                className="cursor-pointer"
                disabled={
                  saved.isPending || isDirty || !canComplete || !canCompleteNow
                }
              >
                <Check aria-hidden /> Complete consultation
              </Button>
            }
            title="Complete this consultation?"
            description="The saved consultation summary and any prescription will become available to the patient. Your private clinical notes stay private. The clinical record will be locked after completion."
            confirmLabel="Complete consultation"
            destructive={false}
            action={() => clinicalApi.status(id, 'COMPLETED')}
            onSuccess={() => {
              toast.success('Consultation completed');
              void invalidateClinical(client);
            }}
          />
          <p className="basis-full text-xs text-muted-foreground" role="status">
            {saved.isPending
              ? 'Saving your draft…'
              : isDirty
                ? 'Unsaved changes. Save your draft before completing.'
                : !canComplete
                  ? 'Save symptoms and a diagnosis to complete the consultation.'
                  : !canCompleteNow
                    ? 'Completion is available from ' + completionOpensAt + '.'
                    : 'Draft saved.'}
          </p>
        </div>
      </fieldset>
    </form>
  );
}
