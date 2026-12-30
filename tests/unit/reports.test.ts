import { describe, expect, it } from "vitest";
import { toCsv } from "@/features/reports/csv";
import { isValidRange, parsePeriod, rangeOf } from "@/features/reports/period";
import { average, change, hourRange, niceCeiling, trend, weekdayRange } from "@/features/reports/report";

describe("report period", () => {
  const today = "2026-12-30"; // a Wednesday

  it("opens on the current month, compared with the same days of the month before", () => {
    expect(parsePeriod({}, today)).toEqual({
      preset: "month", from: "2026-12-01", to: "2026-12-31",
      compare: { from: "2026-11-01", to: "2026-11-30" }, previousDay: "2026-11-30", nextDay: null,
    });
    expect(parsePeriod({}, "2026-12-10").compare).toEqual({ from: "2026-11-01", to: "2026-11-10" });
    // A finished month is compared with the whole month before.
    expect(parsePeriod({ period: "month", day: "2026-11-15" }, today)).toMatchObject({
      from: "2026-11-01", to: "2026-11-30", compare: { from: "2026-10-01", to: "2026-10-31" }, nextDay: "2026-12-01",
    });
  });

  it("knows the length of months, and weeks run from Saturday to Friday", () => {
    expect(rangeOf("month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(rangeOf("week", today)).toEqual({ from: "2026-12-26", to: "2027-01-01" });
    expect(parsePeriod({ period: "week" }, today).compare).toEqual({ from: "2026-12-19", to: "2026-12-23" });
    expect(parsePeriod({ period: "today" }, today)).toMatchObject({ from: today, to: today, compare: { from: "2026-12-29", to: "2026-12-29" } });
    expect(rangeOf("year", today)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });

  it("compares chosen dates with as many days before them", () => {
    expect(parsePeriod({ from: "2026-10-11", to: "2026-10-20" }, today)).toMatchObject({
      preset: "custom", from: "2026-10-11", to: "2026-10-20", compare: { from: "2026-10-01", to: "2026-10-10" }, previousDay: null, nextDay: null,
    });
  });

  it("falls back to this month when the address makes no sense", () => {
    for (const search of [{ from: "2026-10-20", to: "2026-10-11" }, { from: "2020-01-01", to: "2026-01-01" }, { from: "x", to: "" }, { period: "decade" }, { day: "2030-01-01" }]) {
      expect(parsePeriod(search, today)).toMatchObject({ preset: "month", from: "2026-12-01" });
    }
    expect(isValidRange("2026-02-30", "2026-03-01")).toBe(false);
  });
});

describe("report figures", () => {
  const sale = (day: string, services: number, products: number) => ({ day, services, products, revenue: services + products, visits: 1, tips: 0 });

  it("fills the days without sales, and groups long periods by month", () => {
    expect(trend([sale("2026-12-02", 800, 100)], { from: "2026-12-01", to: "2026-12-03" }).map((p) => p.revenue)).toEqual([0, 900, 0]);
    const year = trend([sale("2026-01-31", 100, 0), sale("2026-02-01", 200, 0), sale("2026-02-28", 300, 50)], { from: "2026-01-01", to: "2026-12-31" });
    expect(year).toHaveLength(12);
    expect(year[1]).toEqual({ key: "2026-02", services: 500, products: 50, revenue: 550, visits: 2 });
  });

  it("lists every hour between the first and last sale, and the week from Saturday", () => {
    expect(hourRange([{ hour: 11, visits: 1, revenue: 5 }, { hour: 9, visits: 1, revenue: 5 }]).map((h) => h.hour)).toEqual([9, 10, 11]);
    expect(hourRange([])).toEqual([]);
    expect(weekdayRange([]).map((d) => d.weekday)).toEqual([6, 7, 1, 2, 3, 4, 5]);
  });

  it("never divides by zero", () => {
    expect(average(1000, 3)).toBe(333);
    expect(average(0, 0)).toBeNull();
    expect(change(150, 100)).toBe(0.5);
    expect(change(150, 0)).toBeNull();
    expect([0, 7, 12, 240, 90000].map(niceCeiling)).toEqual([1, 8, 15, 300, 100000]);
  });
});

describe("CSV export", () => {
  it("writes amounts the way Excel reads them in each language", () => {
    const rows = [["Client", "Total"], ["Sami; fils", { amount: 150050 }], ['Le "Boss"', 3]];
    expect(toCsv(rows, "fr", "DZD")).toBe('\uFEFFClient;Total\r\n"Sami; fils";1500,50\r\n"Le ""Boss""";3\r\n');
    expect(toCsv([["a", { amount: 150050 }]], "en", "DZD")).toBe("\uFEFFa,1500.50\r\n");
    expect(toCsv([[{ amount: -500 }]], "fr", "DZD")).toBe("\uFEFF-5,00\r\n");
  });

  it("never lets a name typed by a client run as a formula", () => {
    for (const name of ["=1+1", "+33", "-2", "@SUM(A1)", " =1", "\t=1"]) {
      expect(toCsv([[name]], "fr", "DZD")).toBe(`\uFEFF'${name}\r\n`);
    }
  });
});
