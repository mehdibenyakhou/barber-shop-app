/** One column of the calendar: one barber on one day (pure, no I/O). */
import type { Period } from "@/features/staff/hours";
import { addDays, addMinutes, parseShopDateTime, toZonedParts } from "@/lib/dates";
import { barberSlots, type Interval } from "./slots";

/** Minutes after midnight, shop time. */
export type Block = { start: number; end: number };

export type CalendarDay = {
  barberId: string;
  day: string;
  /** Opening hours of the barber that day. */
  open: Block[];
  /** Holidays and absences. */
  off: Block[];
  /** Times already given, merged: nothing tells how many visits, or whose. */
  taken: Block[];
  /** Start times where the whole service fits. */
  free: { minute: number; start: Date }[];
};

/** The part of an interval that falls on a day, or null. */
export function blockOnDay(interval: Interval, day: string, timeZone: string): Block | null {
  const dayStart = parseShopDateTime(day, "00:00", timeZone);
  const dayEnd = parseShopDateTime(addDays(day, 1), "00:00", timeZone);
  if (interval.start >= dayEnd || interval.end <= dayStart) return null;
  const minute = (at: Date) => {
    const { hour, minute: m } = toZonedParts(at, timeZone);
    return hour * 60 + m;
  };
  return {
    start: interval.start <= dayStart ? 0 : minute(interval.start),
    end: interval.end >= dayEnd ? 24 * 60 : minute(interval.end),
  };
}

export function mergeBlocks(blocks: readonly Block[]): Block[] {
  const merged: Block[] = [];
  for (const block of [...blocks].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && block.start <= last.end) last.end = Math.max(last.end, block.end);
    else merged.push({ ...block });
  }
  return merged;
}

export function calendarDay(params: {
  barberId: string;
  day: string;
  timeZone: string;
  durationMinutes: number;
  now: Date;
  periods: readonly Period[];
  busy: readonly (Interval & { dayOff: boolean })[];
}): CalendarDay {
  const { barberId, day, timeZone, durationMinutes, now, periods, busy } = params;
  const blocks = (dayOff: boolean) =>
    mergeBlocks(busy.filter((b) => b.dayOff === dayOff).flatMap((b) => blockOnDay(b, day, timeZone) ?? []));
  const free = barberSlots({ day, timeZone, durationMinutes, now }, { barberId, periods, timeOff: [], bookings: busy });
  return {
    barberId,
    day,
    open: mergeBlocks(periods),
    off: blocks(true),
    taken: blocks(false),
    free: free.map(({ start }) => ({ minute: blockOnDay({ start, end: addMinutes(start, 1) }, day, timeZone)!.start, start })),
  };
}

/** Whole hours that hold every block; a usual day when there is nothing to show. */
export function hoursRange(blocks: readonly Block[]): Block {
  if (blocks.length === 0) return { start: 9 * 60, end: 18 * 60 };
  return {
    start: Math.floor(Math.min(...blocks.map((b) => b.start)) / 60) * 60,
    end: Math.ceil(Math.max(...blocks.map((b) => b.end)) / 60) * 60,
  };
}
