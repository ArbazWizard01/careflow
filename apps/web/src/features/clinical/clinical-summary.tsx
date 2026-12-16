import type { Consultation, Medication } from '@careflow/shared';

export function MedicationItems({ items }: { items: Medication[] }) {
  return (
    <ul className="divide-y rounded-lg border">
      {items.map((item, index) => (
        <li key={index} className="break-words p-3">
          <p className="font-medium">{item.medicationName}</p>
          <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Dosage</dt>
              <dd>{item.dosage}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Frequency</dt>
              <dd>{item.frequency}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Duration</dt>
              <dd>{item.duration}</dd>
            </div>
          </dl>
          {item.instructions && (
            <p className="mt-2 whitespace-pre-wrap text-sm">
              {item.instructions}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ClinicalSummary({ record }: { record: Consultation }) {
  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="text-lg font-semibold">Consultation summary</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {(
          [
            ['Symptoms', record.symptoms],
            ['Diagnosis', record.diagnosis],
            ['Treatment plan', record.treatmentPlan],
            ['Follow-up date', record.followUpDate],
            ['Private clinical notes', record.clinicalNotes],
          ] as const
        ).map(([label, value]) =>
          value ? (
            <div key={label} className="min-w-0">
              <dt className="text-sm font-medium">{label}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
                {value}
              </dd>
            </div>
          ) : null,
        )}
      </dl>
    </section>
  );
}
