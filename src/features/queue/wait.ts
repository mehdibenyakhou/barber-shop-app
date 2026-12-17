/**
 * Estimated wait for the walk-in queue.
 *
 * Walk-ins are served in queue order. Each one goes to the barber who can start it
 * first (or only to the barber the client asked for): the earliest moment from `now`
 * when the barber is free for the whole service, between their bookings and days off.
 * Walk-ins placed earlier in the queue count as busy time for the ones after them.
 */

export type Interval = { start: Date; end: Date };

export type QueueBarber = { id: string; busy: Interval[] };

export type QueueEntry = { id: string; durationMinutes: number; barberId: string | null };

export type WaitEstimate = { id: string; barberId: string | null; startsAt: Date | null; waitMinutes: number | null };

const MINUTE = 60_000;

/** Earliest start >= from when [start, start + minutes) touches no busy interval. */
export function earliestFreeStart(busy: Interval[], from: Date, minutes: number): Date {
  const sorted = [...busy].sort((a, b) => a.start.getTime() - b.start.getTime());
  let start = from.getTime();
  const length = minutes * MINUTE;
  for (const interval of sorted) {
    if (interval.end.getTime() <= start) continue; // already over
    if (interval.start.getTime() >= start + length) break; // fits before it
    start = Math.max(start, interval.end.getTime()); // overlaps: try right after it
  }
  return new Date(start);
}

export function estimateWaits(now: Date, barbers: QueueBarber[], queue: QueueEntry[]): WaitEstimate[] {
  // Copies: the queue adds busy time as it goes.
  const busy = new Map(barbers.map((b) => [b.id, [...b.busy]]));
  return queue.map((entry) => {
    const candidates = entry.barberId ? barbers.filter((b) => b.id === entry.barberId) : barbers;
    let best: { barberId: string; start: Date } | null = null;
    for (const barber of candidates) {
      const start = earliestFreeStart(busy.get(barber.id)!, now, entry.durationMinutes);
      if (!best || start < best.start) best = { barberId: barber.id, start };
    }
    if (!best) return { id: entry.id, barberId: entry.barberId, startsAt: null, waitMinutes: null };
    busy.get(best.barberId)!.push({ start: best.start, end: new Date(best.start.getTime() + entry.durationMinutes * MINUTE) });
    return {
      id: entry.id,
      barberId: best.barberId,
      startsAt: best.start,
      waitMinutes: Math.max(0, Math.ceil((best.start.getTime() - now.getTime()) / MINUTE)),
    };
  });
}
