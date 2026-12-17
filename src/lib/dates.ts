/**
 * Times are stored in UTC and shown in the shop's time zone (Africa/Algiers by default).
 * These helpers convert between a shop's wall-clock time and UTC, including on
 * days when the clock changes (daylight saving time) in zones that have it.
 */
import type { Locale } from "@/i18n/routing";
import { intlLocale } from "@/lib/money";

export const DEFAULT_SHOP_TIME_ZONE = "Africa/Algiers";

export type ZonedParts = {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
};

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/** Wall-clock date and time of a UTC instant in a time zone. */
export function toZonedParts(instant: Date, timeZone: string): ZonedParts {
  const values: Record<string, number> = {};
  for (const part of partsFormatter(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return {
    year: values.year ?? 0,
    month: values.month ?? 0,
    day: values.day ?? 0,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
  };
}

/** Offset of the time zone from UTC at an instant, in minutes (Algiers: +60). */
export function timeZoneOffsetMinutes(instant: Date, timeZone: string): number {
  const p = toZonedParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const truncated = Math.floor(instant.getTime() / 60_000) * 60_000;
  return Math.round((asUtc - truncated) / 60_000);
}

/**
 * UTC instant of a wall-clock time in a time zone.
 * A time skipped by a DST jump (e.g. 02:30 in Paris on the last Sunday of March)
 * resolves to the instant just after the jump; a repeated time resolves to the first one.
 */
export function zonedTimeToUtc(
  date: { year: number; month: number; day: number },
  time: { hour: number; minute: number },
  timeZone: string,
): Date {
  const wallAsUtc = Date.UTC(date.year, date.month - 1, date.day, time.hour, time.minute);
  // Try the offsets in effect a few hours around the target and keep a consistent one.
  const candidates = [-12, 0, 12].map((h) => timeZoneOffsetMinutes(new Date(wallAsUtc + h * 3_600_000), timeZone));
  for (const offset of [...new Set(candidates)].sort((a, b) => b - a)) {
    const instant = new Date(wallAsUtc - offset * 60_000);
    const back = toZonedParts(instant, timeZone);
    if (back.hour === time.hour && back.minute === time.minute && back.day === date.day) return instant;
  }
  // Skipped local time (DST gap): use the smaller offset, which lands after the jump.
  const offset = Math.min(...candidates);
  return new Date(wallAsUtc - offset * 60_000);
}

/** Parses "YYYY-MM-DD" and "HH:mm" in a shop time zone into a UTC Date. */
export function parseShopDateTime(day: string, time: string, timeZone: string): Date {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) throw new RangeError(`invalid date/time: ${day} ${time}`);
  return zonedTimeToUtc(
    { year: Number(d[1]), month: Number(d[2]), day: Number(d[3]) },
    { hour: Number(t[1]), minute: Number(t[2]) },
    timeZone,
  );
}

/** "YYYY-MM-DD" of an instant in the shop time zone. */
export function shopDayKey(instant: Date, timeZone: string): string {
  const p = toZonedParts(instant, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * 60_000);
}

/** Localized date and time in the shop time zone, e.g. "lundi 14 décembre 2026 à 09:00". */
export function formatShopDateTime(
  instant: Date,
  locale: Locale,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "full", timeStyle: "short" },
): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { ...options, timeZone, hourCycle: "h23" }).format(instant);
}

export function formatShopTime(instant: Date, locale: Locale, timeZone: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(instant);
}

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar day written "YYYY-MM-DD". */
export function isDayKey(value: string | undefined): value is string {
  const m = value ? DAY_KEY.exec(value) : null;
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === value;
}

/** Calendar arithmetic on "YYYY-MM-DD" keys (no time zone involved). */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** First day of the week containing `day`. Weeks start on Saturday, as in Algeria. */
export function weekStart(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday ... 6 = Saturday
  return addDays(day, -((weekday + 1) % 7));
}
