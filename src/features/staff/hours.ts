/** Weekly hours are typed as "09:00-13:00, 14:00-19:00" (a break is the gap between periods). */

export type Period = { start: number; end: number }; // minutes after midnight, shop time

const PERIOD = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;

function toMinutes(h: string, m: string): number | null {
  const hours = Number(h);
  const minutes = Number(m);
  if (minutes > 59 || hours > 24 || (hours === 24 && minutes > 0)) return null;
  return hours * 60 + minutes;
}

/** Parses a day's periods. Empty text means a day off. Returns null if invalid or overlapping. */
export function parsePeriods(input: string): Period[] | null {
  const text = input.trim();
  if (text === "") return [];
  const periods: Period[] = [];
  for (const chunk of text.split(/[,;]/)) {
    const match = PERIOD.exec(chunk.trim());
    if (!match) return null;
    const start = toMinutes(match[1]!, match[2]!);
    const end = toMinutes(match[3]!, match[4]!);
    if (start === null || end === null || end <= start) return null;
    periods.push({ start, end });
  }
  periods.sort((a, b) => a.start - b.start);
  for (let i = 1; i < periods.length; i++) {
    if (periods[i]!.start < periods[i - 1]!.end) return null;
  }
  return periods;
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatPeriods(periods: readonly Period[]): string {
  return [...periods]
    .sort((a, b) => a.start - b.start)
    .map((p) => `${formatMinutes(p.start)}-${formatMinutes(p.end)}`)
    .join(", ");
}

/** ISO weekdays in the order an Algerian shop week is shown: Saturday first. */
export const WEEK_ORDER = [6, 7, 1, 2, 3, 4, 5] as const;
