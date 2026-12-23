export type OpenPeriod = { start: number; end: number };
export type DayHours = { weekday: number; periods: OpenPeriod[] };

/**
 * Opening hours of the shop: it is open whenever at least one barber works.
 * Minutes after midnight, one entry per ISO weekday (no period = closed).
 */
export function openingHours(rows: readonly (OpenPeriod & { weekday: number })[]): DayHours[] {
  if (rows.length === 0) return [];
  return Array.from({ length: 7 }, (_, i) => {
    const weekday = i + 1;
    const periods: OpenPeriod[] = [];
    for (const { start, end } of rows.filter((r) => r.weekday === weekday).sort((a, b) => a.start - b.start)) {
      const last = periods.at(-1);
      if (last && start <= last.end) last.end = Math.max(last.end, end);
      else periods.push({ start, end });
    }
    return { weekday, periods };
  });
}

/** 540 -> "09:00" */
export function formatMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
