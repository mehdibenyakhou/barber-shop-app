import { addDays, isDayKey, weekStart } from "@/lib/dates";

export const PRESETS = ["today", "week", "month", "year"] as const;
export type Preset = (typeof PRESETS)[number];

/** Whole days, first and last included, written "YYYY-MM-DD". */
export type DayRange = { from: string; to: string };

export type Period = DayRange & {
  preset: Preset | "custom";
  /** The period just before, cut to the same number of days while this one is still running. */
  compare: DayRange;
  /** Days to open with the ‹ and › buttons; no "next" once today is reached. */
  previousDay: string | null;
  nextDay: string | null;
};

/** Longest period the database accepts (see private.report_period). */
const MAX_DAYS = 1100;

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function isValidRange(from: string | undefined, to: string | undefined): boolean {
  return isDayKey(from) && isDayKey(to) && from <= to && daysBetween(from, to) <= MAX_DAYS;
}

/** The whole day, week (Saturday to Friday), month or year around a day. */
export function rangeOf(preset: Preset, day: string): DayRange {
  if (preset === "today") return { from: day, to: day };
  if (preset === "week") return { from: weekStart(day), to: addDays(weekStart(day), 6) };
  if (preset === "year") return { from: `${day.slice(0, 4)}-01-01`, to: `${day.slice(0, 4)}-12-31` };
  const from = `${day.slice(0, 7)}-01`;
  return { from, to: addDays(`${addDays(from, 31).slice(0, 7)}-01`, -1) };
}

type Search = { period?: string; day?: string; from?: string; to?: string };

/** Reads the address of the page; anything unusable falls back to the current month. */
export function parsePeriod(search: Search, today: string): Period {
  if (search.from !== undefined && search.to !== undefined && isValidRange(search.from, search.to)) {
    const range = { from: search.from, to: search.to };
    const length = daysBetween(range.from, range.to) + 1;
    const before = { from: addDays(range.from, -length), to: addDays(range.from, -1) };
    return { ...range, preset: "custom", compare: sameLength(range, before, today), previousDay: null, nextDay: null };
  }
  const preset = PRESETS.find((p) => p === search.period) ?? "month";
  const day = isDayKey(search.day) && search.day <= today ? search.day : today;
  const range = rangeOf(preset, day);
  const previousDay = addDays(range.from, -1);
  const nextDay = addDays(range.to, 1);
  return {
    ...range,
    preset,
    compare: sameLength(range, rangeOf(preset, previousDay), today),
    previousDay,
    nextDay: nextDay <= today ? nextDay : null,
  };
}

/** On the 10th, a month is compared with the first 10 days of the month before. */
function sameLength(range: DayRange, before: DayRange, today: string): DayRange {
  if (today < range.from || today >= range.to) return before;
  const end = addDays(before.from, daysBetween(range.from, today));
  return { from: before.from, to: end < before.to ? end : before.to };
}
