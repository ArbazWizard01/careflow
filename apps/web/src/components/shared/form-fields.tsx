import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

type Props = ComponentProps<'input'> & {
  id: string;
  label: string;
  error?: string;
};

export function TextField({ id, label, error, className, ...input }: Props) {
  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? id + '-error' : undefined}
        {...input}
      />
      {error && (
        <p id={id + '-error'} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export const FIELD_CLASS =
  'min-h-9 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';
