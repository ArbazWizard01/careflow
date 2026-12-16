'use client';

import { type ComponentProps, useId, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Popover } from 'radix-ui';
import {
  DayPicker,
  type DropdownProps,
  TZDate,
  useDayPicker,
} from 'react-day-picker';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { TextField } from './form-fields';
import { cn } from '@/lib/utils';

const EMPTY = '__careflow_unset__';

export function ChoiceField({
  id,
  label,
  value,
  onChange,
  options,
  disabled,
  error,
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  error?: string;
}) {
  const generated = useId();
  const identifier = id ?? generated;
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={identifier}>{label}</Label>
      <Select
        value={value || EMPTY}
        disabled={disabled}
        onValueChange={(next) => onChange(next === EMPTY ? '' : next)}
      >
        <SelectTrigger
          id={identifier}
          className="w-full bg-card"
          aria-invalid={!!error}
          aria-describedby={error ? identifier + '-error' : undefined}
        >
          <SelectValue placeholder="Select an option" />
        </SelectTrigger>
        <SelectContent
          align="start"
          sideOffset={5}
          collisionPadding={10}
          className="z-[70]"
        >
          {options.map(({ value: key, label: name }) => (
            <SelectItem key={key || EMPTY} value={key || EMPTY}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <p id={identifier + '-error'} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function clinicDay(zone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (name: string) => parts.find(({ type }) => type === name)?.value;
  return [part('year'), part('month'), part('day')].join('-');
}

export function addCalendarDays(value: string, days: number) {
  const date = new Date(value + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function toDate(input: string | undefined, zone: string) {
  if (!input || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return undefined;
  const [year, month, day] = input.split('-').map(Number);
  try {
    const date = TZDate.tz(zone, year, month - 1, day, 12);
    return clinicDay(zone, date) === input ? date : undefined;
  } catch {
    return undefined;
  }
}

function CalendarDropdown({
  unit,
  options,
  value,
  disabled,
  'aria-label': label,
}: DropdownProps & { unit: 'month' | 'year' }) {
  const { months, dayPickerProps, goToMonth } = useDayPicker();
  const current = months[0].date;

  return (
    <Select
      value={String(value)}
      disabled={disabled}
      onValueChange={(next) => {
        const year = unit === 'year' ? Number(next) : current.getFullYear();
        const month = unit === 'month' ? Number(next) : current.getMonth();
        goToMonth(
          TZDate.tz(dayPickerProps.timeZone ?? 'UTC', year, month, 1, 12),
        );
      }}
    >
      <SelectTrigger
        aria-label={label}
        size="sm"
        className="min-w-0 gap-1 bg-card px-2 text-xs font-medium hover:bg-accent"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent collisionPadding={8} className="z-[80]">
        {options?.map((option) => (
          <SelectItem
            key={option.value}
            value={String(option.value)}
            disabled={option.disabled}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const calendarComponents = {
  MonthsDropdown: (props: DropdownProps) => (
    <CalendarDropdown {...props} unit="month" />
  ),
  YearsDropdown: (props: DropdownProps) => (
    <CalendarDropdown {...props} unit="year" />
  ),
};

export function CalendarField({
  id,
  label,
  value,
  onChange,
  timezone = 'UTC',
  min,
  max,
  disabled,
  error,
  clear = true,
  dateInput,
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  timezone?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  error?: string;
  clear?: boolean;
  dateInput?: Pick<
    ComponentProps<typeof Input>,
    'name' | 'value' | 'onChange' | 'onBlur' | 'ref'
  >;
}) {
  const generated = useId();
  const identifier = id ?? generated;
  const [open, setOpen] = useState(false);
  const selected = toDate(value, timezone);
  const minimum = toDate(min, timezone);
  const maximum = toDate(max, timezone);
  const blocked = [
    ...(minimum ? [{ before: minimum }] : []),
    ...(maximum ? [{ after: maximum }] : []),
  ];
  const describedBy = error ? identifier + '-error' : undefined;
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={identifier}>{label}</Label>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <div className="flex items-center gap-2">
          {dateInput && (
            <Input
              {...dateInput}
              id={identifier}
              placeholder="DD/MM/YYYY"
              inputMode="text"
              autoComplete="bday"
              autoCapitalize="off"
              spellCheck={false}
              disabled={disabled}
              aria-invalid={!!error}
              aria-describedby={describedBy}
              className="min-w-0 bg-card"
            />
          )}
          <Popover.Trigger asChild>
            <Button
              id={dateInput ? undefined : identifier}
              aria-label={
                dateInput
                  ? 'Open ' + label.toLowerCase() + ' calendar'
                  : undefined
              }
              variant="outline"
              size={dateInput ? 'icon' : 'default'}
              type="button"
              disabled={disabled}
              aria-invalid={!dateInput && !!error}
              aria-describedby={dateInput ? undefined : describedBy}
              className={cn(
                'bg-card',
                dateInput
                  ? 'shrink-0 text-primary'
                  : 'w-full justify-start gap-2 text-left font-normal',
                !dateInput && !selected && 'text-muted-foreground',
              )}
            >
              <CalendarDays className="shrink-0" aria-hidden />
              {!dateInput && (
                <span className="truncate">
                  {selected
                    ? new Intl.DateTimeFormat('en-IN', {
                        dateStyle: 'medium',
                        timeZone: timezone,
                      }).format(selected)
                    : 'Select a date'}
                </span>
              )}
            </Button>
          </Popover.Trigger>
        </div>
        <Popover.Portal>
          <Popover.Content
            aria-label={label + ' calendar'}
            align="start"
            sideOffset={6}
            collisionPadding={8}
            className="clinic-calendar z-[75] max-h-(--radix-popover-content-available-height) w-62 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border bg-popover p-2 text-popover-foreground shadow-lg"
            onOpenAutoFocus={(event) => event.preventDefault()}
          >
            <DayPicker
              mode="single"
              timeZone={timezone}
              selected={selected}
              today={toDate(clinicDay(timezone), timezone)}
              defaultMonth={selected ?? minimum ?? maximum}
              startMonth={minimum ?? TZDate.tz(timezone, 1900, 0, 1, 12)}
              endMonth={maximum ?? TZDate.tz(timezone, 2100, 11, 31, 12)}
              captionLayout={
                minimum && maximum && !dateInput ? 'label' : 'dropdown'
              }
              navLayout="around"
              components={calendarComponents}
              formatters={{
                formatMonthDropdown: (month) =>
                  new Intl.DateTimeFormat('en', {
                    month: 'short',
                    timeZone: timezone,
                  }).format(month),
              }}
              reverseYears={!!dateInput}
              disabled={blocked}
              autoFocus
              showOutsideDays
              onSelect={(date) => {
                if (date) {
                  onChange(clinicDay(timezone, date));
                  setOpen(false);
                }
              }}
            />
            {clear && selected && (
              <div className="mt-1 flex justify-end border-t pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                >
                  Clear date
                </Button>
              </div>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {error && (
        <p id={identifier + '-error'} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function ClinicDateTimeField({
  id,
  label,
  timezone,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  timezone: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const [date = '', time = ''] = value.split('T');
  const today = clinicDay(timezone);
  return (
    <div className="grid items-start gap-2 sm:grid-cols-2">
      <CalendarField
        id={id}
        label={label + ' date'}
        value={date}
        min={today}
        timezone={timezone}
        error={error}
        onChange={(next) =>
          onChange(next ? next + 'T' + (time || '09:00') : '')
        }
      />
      <TextField
        id={id + '-time'}
        type="time"
        label={label + ' time'}
        value={time}
        onChange={(event) =>
          onChange(
            event.target.value
              ? (date || today) + 'T' + event.target.value
              : '',
          )
        }
      />
    </div>
  );
}
