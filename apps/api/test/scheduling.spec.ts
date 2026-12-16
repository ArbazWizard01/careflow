import { appointmentWorkflow } from '@careflow/shared';
import { Temporal } from '@js-temporal/polyfill';
import {
  clinicDate,
  generateSlots,
  overlaps,
  parseClinicInstant,
  scheduledIntervals,
  scheduledSlotStatus,
  validatePeriod,
} from '../src/modules/availability/scheduling';

const ZONE = 'Asia/Kolkata';
const MONDAY = Temporal.PlainDate.from('2030-01-07');
const PERIOD = { dayOfWeek: 1, startTime: 540, endTime: 660, isActive: true };
const at = (time: string) => parseClinicInstant('2030-01-07T' + time, ZONE);

describe('clinic scheduling', () => {
  it('opens consultation and no-show actions at their exact boundaries', () => {
    const start = +at('10:00');
    const policy = (now: number, started = false) =>
      appointmentWorkflow('CONFIRMED', start, started, now);
    expect(policy(start - 600_001).canStart).toBe(false);
    expect(policy(start - 600_000).canStart).toBe(true);
    expect(policy(start + 899_999).canMarkNoShow).toBe(false);
    expect(policy(start + 900_000).canMarkNoShow).toBe(true);
    expect(policy(start + 900_000, true)).toMatchObject({
      canMarkNoShow: false,
      canCancel: false,
      canReschedule: false,
      canComplete: true,
    });
  });
  it('validates weekday and minute boundaries and permits adjacent periods', () => {
    expect(() => validatePeriod({ ...PERIOD, dayOfWeek: 0 }, [])).toThrow();
    expect(() =>
      validatePeriod({ ...PERIOD, startTime: 600, endTime: 600 }, []),
    ).toThrow();
    expect(() => validatePeriod({ ...PERIOD, endTime: 1441 }, [])).toThrow();
    expect(() =>
      validatePeriod({ ...PERIOD, startTime: 660, endTime: 1440 }, [PERIOD]),
    ).not.toThrow();
  });

  it('rejects overlapping active periods and accepts an inactive draft', () => {
    const interval = { ...PERIOD, startTime: 600, endTime: 720 };
    expect(() => validatePeriod(interval, [PERIOD])).toThrow('overlaps');
    expect(() =>
      validatePeriod({ ...interval, isActive: false }, [PERIOD]),
    ).not.toThrow();
  });

  it('generates UTC slots, omitting past times, time off, and active bookings', () => {
    const blocked = [
      { startAt: at('09:30'), endAt: at('10:00') },
      { startAt: at('10:30'), endAt: at('11:00') },
    ];
    const slots = generateSlots(
      MONDAY,
      2,
      [PERIOD],
      30,
      ZONE,
      blocked,
      at('09:00'),
    );
    expect(slots).toEqual([{ startAt: at('10:00'), endAt: at('10:30') }]);
    expect(slots[0].startAt.toISOString()).toBe('2030-01-07T04:30:00.000Z');
  });

  it('does not treat adjacent intervals as overlapping', () => {
    expect(
      overlaps(
        { startAt: at('09:00'), endAt: at('09:30') },
        { startAt: at('09:30'), endAt: at('10:00') },
      ),
    ).toBe(false);
  });

  it('keeps past, booked and blocked slots in chronological order', () => {
    const slots = scheduledIntervals(MONDAY, 1, [PERIOD], 30, ZONE);
    expect(
      slots.map((slot) =>
        scheduledSlotStatus(slot, at('09:00'), [slots[1]], [slots[2]], true),
      ),
    ).toEqual(['PAST', 'BOOKED', 'UNAVAILABLE', 'AVAILABLE']);
    expect(scheduledSlotStatus(slots[3], at('09:00'), [], [], false)).toBe(
      'UNAVAILABLE',
    );
  });

  it('rejects DST ambiguities and nonexistent local time', () => {
    expect(() =>
      parseClinicInstant('2026-11-01T01:30', 'America/New_York'),
    ).toThrow('unambiguous');
    expect(() =>
      parseClinicInstant('2026-03-08T02:30', 'America/New_York'),
    ).toThrow('unambiguous');
    expect(clinicDate(new Date('2030-01-06T20:00Z'), ZONE).toString()).toBe(
      '2030-01-07',
    );
  });
});
