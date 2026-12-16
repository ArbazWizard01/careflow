export function formatClinicDate(
  value: string,
  zone: string,
  options: Intl.DateTimeFormatOptions,
) {
  if (!Number.isFinite(Date.parse(value))) return 'Date unavailable';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      ...options,
      timeZone: zone,
    }).format(new Date(value));
  } catch {
    return 'Date unavailable';
  }
}

export function clinicInput(value: string, zone: string) {
  if (!Number.isFinite(Date.parse(value))) return '';
  try {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .format(new Date(value))
      .replace(' ', 'T');
  } catch {
    return '';
  }
}

export function formatFee(fee: string) {
  const amount = Number(fee);
  return fee && Number.isFinite(amount)
    ? new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
      }).format(amount)
    : 'Fee unavailable';
}

export function minutesToTime(minutes: number) {
  return (
    String(Math.floor(minutes / 60)).padStart(2, '0') +
    ':' +
    String(minutes % 60).padStart(2, '0')
  );
}

export function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;
