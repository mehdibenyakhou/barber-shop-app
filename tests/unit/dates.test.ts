import { describe, expect, it } from "vitest";
import {
  addDays,
  isDayKey,
  weekStart,
  addMinutes,
  formatShopTime,
  parseShopDateTime,
  shopDayKey,
  timeZoneOffsetMinutes,
  toZonedParts,
} from "@/lib/dates";

const ALGIERS = "Africa/Algiers";
const PARIS = "Europe/Paris";

describe("Algiers (UTC+1, no DST)", () => {
  it("09:00 shop time is 08:00 UTC, summer and winter", () => {
    expect(parseShopDateTime("2026-12-14", "09:00", ALGIERS).toISOString()).toBe("2026-12-14T08:00:00.000Z");
    expect(parseShopDateTime("2026-07-14", "09:00", ALGIERS).toISOString()).toBe("2026-07-14T08:00:00.000Z");
  });

  it("shows a stored UTC time in shop time", () => {
    const instant = new Date("2026-12-14T08:00:00Z");
    expect(formatShopTime(instant, "fr", ALGIERS)).toBe("09:00");
    expect(shopDayKey(new Date("2026-12-14T23:30:00Z"), ALGIERS)).toBe("2026-12-15");
  });
});

describe("a zone with daylight saving time (Paris)", () => {
  it("09:00 the day before and the day of the spring change", () => {
    expect(parseShopDateTime("2026-03-28", "09:00", PARIS).toISOString()).toBe("2026-03-28T08:00:00.000Z");
    expect(parseShopDateTime("2026-03-29", "09:00", PARIS).toISOString()).toBe("2026-03-29T07:00:00.000Z");
  });

  it("09:00 on the autumn change day", () => {
    expect(parseShopDateTime("2026-10-25", "09:00", PARIS).toISOString()).toBe("2026-10-25T08:00:00.000Z");
  });

  it("an appointment at 09:00 shop time round-trips across the change", () => {
    for (const day of ["2026-03-28", "2026-03-29", "2026-03-30", "2026-10-24", "2026-10-25", "2026-10-26"]) {
      const instant = parseShopDateTime(day, "09:00", PARIS);
      expect(formatShopTime(instant, "fr", PARIS)).toBe("09:00");
      expect(shopDayKey(instant, PARIS)).toBe(day);
    }
  });

  it("a time skipped by the jump (02:30) lands after it", () => {
    const instant = parseShopDateTime("2026-03-29", "02:30", PARIS);
    expect(toZonedParts(instant, PARIS).hour).toBe(3);
  });

  it("reports the offset", () => {
    expect(timeZoneOffsetMinutes(new Date("2026-01-15T12:00:00Z"), PARIS)).toBe(60);
    expect(timeZoneOffsetMinutes(new Date("2026-07-15T12:00:00Z"), PARIS)).toBe(120);
  });
});

describe("addMinutes", () => {
  it("adds real elapsed minutes", () => {
    expect(addMinutes(new Date("2026-12-14T08:00:00Z"), 45).toISOString()).toBe("2026-12-14T08:45:00.000Z");
  });
});

describe("day keys", () => {
  it("validates real calendar days only", () => {
    expect(isDayKey("2026-12-14")).toBe(true);
    expect(isDayKey("2026-02-30")).toBe(false);
    expect(isDayKey("14/12/2026")).toBe(false);
    expect(isDayKey(undefined)).toBe(false);
  });

  it("adds days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("weeks start on Saturday", () => {
    expect(weekStart("2026-12-12")).toBe("2026-12-12"); // Saturday
    expect(weekStart("2026-12-13")).toBe("2026-12-12"); // Sunday
    expect(weekStart("2026-12-18")).toBe("2026-12-12"); // Friday
    expect(weekStart("2026-12-19")).toBe("2026-12-19"); // next Saturday
  });
});
