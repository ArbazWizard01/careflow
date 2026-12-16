'use client';

import type { AssistSlot, SlotStatus } from '@careflow/shared';
import { useEffect, useId, useState } from 'react';
import { formatClinicDate } from '@/lib/clinic-format';
import { cn } from '@/lib/utils';

const appearance = {
  AVAILABLE: 'border bg-card hover:bg-secondary',
  SELECTED: 'border-primary bg-primary text-primary-foreground',
  BOOKED:
    'border-destructive/25 bg-danger-surface text-destructive line-through',
  PAST: 'border bg-muted text-muted-foreground',
  UNAVAILABLE: 'border border-dashed bg-muted/40 text-muted-foreground',
};
const reason = {
  BOOKED: 'Already booked',
  PAST: 'Time has passed',
  UNAVAILABLE: 'Unavailable',
};

function SlotButton({
  label,
  state,
  onSelect,
}: {
  label: string;
  state: keyof typeof appearance;
  onSelect: () => void;
}) {
  const id = useId();
  const [tapped, setTapped] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const blocked = state in reason;
  const help = blocked ? reason[state as keyof typeof reason] : undefined;
  return (
    <div className="group relative min-w-0">
      <button
        type="button"
        aria-disabled={blocked || undefined}
        aria-pressed={!blocked ? state === 'SELECTED' : undefined}
        aria-describedby={help ? id : undefined}
        className={cn(
          'min-h-10 w-full rounded-md px-1 text-center text-xs font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring',
          appearance[state],
        )}
        onMouseEnter={() => setDismissed(false)}
        onFocus={() => setDismissed(false)}
        onClick={() => {
          if (blocked) {
            setDismissed(false);
            setTapped(true);
          } else onSelect();
        }}
        onBlur={() => setTapped(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setTapped(false);
            setDismissed(true);
          }
        }}
      >
        {label}
      </button>
      {help && (
        <span
          id={id}
          role="tooltip"
          className={cn(
            'pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 w-max max-w-28 -translate-x-1/2 rounded bg-foreground px-2 py-1 text-xs text-background opacity-0',
            !dismissed &&
              'group-hover:opacity-100 group-focus-within:opacity-100',
            !dismissed && tapped && 'opacity-100',
          )}
        >
          {help}
        </span>
      )}
    </div>
  );
}

export function SlotGrid({
  slots,
  zone,
  selected,
  onSelect,
  hideDay = false,
}: {
  slots: AssistSlot[];
  zone: string;
  selected?: string;
  onSelect: (time: string) => void;
  hideDay?: boolean;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const groups = new Map<string, AssistSlot[]>();
  for (const slot of [...slots].sort((a, b) =>
    a.startAt.localeCompare(b.startAt),
  )) {
    const day = formatClinicDate(slot.startAt, zone, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    const group = groups.get(day) ?? [];
    group.push(slot);
    groups.set(day, group);
  }
  if (!groups.size)
    return (
      <p className="text-sm text-muted-foreground">
        No scheduled times. Choose another date or doctor.
      </p>
    );
  return (
    <div className="space-y-3">
      <ul
        aria-label="Appointment time legend"
        className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
      >
        {(
          [
            ['AVAILABLE', 'Available'],
            ['SELECTED', 'Selected'],
            ['BOOKED', 'Booked'],
            ['UNAVAILABLE', 'Unavailable'],
            ['PAST', 'Past'],
          ] as const
        ).map(([state, label]) => (
          <li key={state} className="flex items-center gap-1">
            <span
              className={cn('size-3 rounded-sm border', appearance[state])}
              aria-hidden
            />
            {label}
          </li>
        ))}
      </ul>
      {[...groups].map(([day, times]) => (
        <div key={day} className="space-y-1">
          {!hideDay && (
            <p className="text-xs font-semibold text-muted-foreground">{day}</p>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
            {times.map(({ startAt, status }) => {
              const current: SlotStatus =
                Date.parse(startAt) <= now ? 'PAST' : (status ?? 'AVAILABLE');
              return (
                <SlotButton
                  key={startAt}
                  label={formatClinicDate(startAt, zone, {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                  state={
                    current === 'AVAILABLE' && selected === startAt
                      ? 'SELECTED'
                      : current
                  }
                  onSelect={() => onSelect(startAt)}
                />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
