/**
 * Free-slot calculation (pure, no I/O).
 * Free = working periods of the day − days off − existing bookings,
 * sliced every `stepMinutes`, long enough for the service, in the shop time zone.
 */
import type { Period } from "@/features/staff/hours";
import { addMinutes, zonedTimeToUtc } from "@/lib/dates";

export type Interval = { start: Date; end: Date };

export type BarberAvailability = {
  barberId: string;
  /** Working periods for the requested day's weekday (minutes after midnight, shop time). */
  periods: readonly Period[];
  timeOff: readonly Interval[];
  bookings: readonly Interval[];
};

export type Slot = {
  start: Date;
  end: Date;
  /** Barbers free for the whole slot. With "any barber", the booking goes to the first one. */
  barberIds: string[];
};

export type SlotQuery = {
  day: string; // "YYYY-MM-DD" in the shop time zone
  timeZone: string;
  durationMinutes: number;
  now: Date;
  barbers: readonly BarberAvailability[];
  stepMinutes?: number;
  /** Minimum notice before a slot can be booked. */
  minNoticeMinutes?: number;
};

/** ISO weekday (1 = Monday ... 7 = Sunday) of a calendar day. */
export function isoWeekday(day: string): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay(); // 0 = Sunday
  return weekday === 0 ? 7 : weekday;
}

function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

function dayParts(day: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) throw new RangeError(`invalid day: ${day}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** Free start times for one barber on one day. */
export function barberSlots(query: Omit<SlotQuery, "barbers">, barber: BarberAvailability): Interval[] {
  const step = query.stepMinutes ?? 15;
  const earliest = addMinutes(query.now, query.minNoticeMinutes ?? 0);
  const date = dayParts(query.day);
  const busy = [...barber.timeOff, ...barber.bookings];
  const result: Interval[] = [];

  for (const period of [...barber.periods].sort((a, b) => a.start - b.start)) {
    for (let minute = period.start; minute + query.durationMinutes <= period.end; minute += step) {
      const start = zonedTimeToUtc(date, { hour: Math.floor(minute / 60), minute: minute % 60 }, query.timeZone);
      const end = addMinutes(start, query.durationMinutes);
      const slot = { start, end };
      if (start < earliest) continue;
      if (busy.some((b) => overlaps(slot, b))) continue;
      result.push(slot);
    }
  }
  return result;
}

/** Free slots for the day; pass one barber for a chosen barber, or all for "any barber". */
export function computeSlots(query: SlotQuery): Slot[] {
  const byStart = new Map<number, Slot>();
  for (const barber of query.barbers) {
    for (const slot of barberSlots(query, barber)) {
      const key = slot.start.getTime();
      const existing = byStart.get(key);
      if (existing) existing.barberIds.push(barber.barberId);
      else byStart.set(key, { start: slot.start, end: slot.end, barberIds: [barber.barberId] });
    }
  }
  return [...byStart.values()].sort((a, b) => a.start.getTime() - b.start.getTime());
}
