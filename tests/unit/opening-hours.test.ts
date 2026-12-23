import { describe, expect, it } from "vitest";
import { formatMinutes, openingHours } from "@/features/home/hours";

describe("openingHours", () => {
  it("joins the periods of all barbers and keeps the common break", () => {
    const hours = openingHours([
      { weekday: 1, start: 840, end: 1140 },
      { weekday: 1, start: 540, end: 780 },
      { weekday: 1, start: 600, end: 800 },
    ]);
    expect(hours).toHaveLength(7);
    expect(hours[0]).toEqual({ weekday: 1, periods: [{ start: 540, end: 800 }, { start: 840, end: 1140 }] });
    expect(hours[4]).toEqual({ weekday: 5, periods: [] });
  });

  it("says nothing when no hours are set", () => {
    expect(openingHours([])).toEqual([]);
  });

  it("formats minutes after midnight", () => {
    expect([0, 545, 1440].map(formatMinutes)).toEqual(["00:00", "09:05", "24:00"]);
  });
});
