import { describe, expect, it } from "vitest";
import { formatPeriods, parsePeriods } from "@/features/staff/hours";

describe("parsePeriods", () => {
  it("reads a day with a lunch break", () => {
    expect(parsePeriods("09:00-13:00, 14:00-19:00")).toEqual([
      { start: 540, end: 780 },
      { start: 840, end: 1140 },
    ]);
  });

  it("accepts single-digit hours and sorts periods", () => {
    expect(parsePeriods("14:00-19:00; 9:00-13:00")).toEqual([
      { start: 540, end: 780 },
      { start: 840, end: 1140 },
    ]);
  });

  it("an empty day is a day off", () => {
    expect(parsePeriods("  ")).toEqual([]);
  });

  it.each(["9-13", "13:00-09:00", "09:00-13:00, 12:00-15:00", "25:00-26:00", "09:60-10:00"])("rejects %s", (text) => {
    expect(parsePeriods(text)).toBeNull();
  });

  it("allows working until midnight", () => {
    expect(parsePeriods("18:00-24:00")).toEqual([{ start: 1080, end: 1440 }]);
  });
});

describe("formatPeriods", () => {
  it("round-trips", () => {
    expect(formatPeriods(parsePeriods("09:00-13:00, 14:00-19:00")!)).toBe("09:00-13:00, 14:00-19:00");
  });
});
