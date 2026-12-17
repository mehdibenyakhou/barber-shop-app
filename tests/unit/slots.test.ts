import { describe, expect, it } from "vitest";
import { computeSlots, isoWeekday, type BarberAvailability } from "@/features/booking/slots";
import { formatShopTime } from "@/lib/dates";

const TZ = "Africa/Algiers"; // UTC+1
const DAY = "2027-01-04"; // a Monday
const BEFORE = new Date("2027-01-01T00:00:00Z");
const at = (hhmm: string, day = DAY) => new Date(`${day}T${hhmm}:00+01:00`);
const times = (slots: { start: Date }[]) => slots.map((s) => formatShopTime(s.start, "fr", TZ));

const fullDay = (id: string, extra: Partial<BarberAvailability> = {}): BarberAvailability => ({
  barberId: id,
  periods: [
    { start: 9 * 60, end: 13 * 60 },
    { start: 14 * 60, end: 19 * 60 },
  ],
  timeOff: [],
  bookings: [],
  ...extra,
});

const base = { day: DAY, timeZone: TZ, now: BEFORE, stepMinutes: 30 };

describe("computeSlots", () => {
  it("skips the lunch break", () => {
    const slots = computeSlots({ ...base, durationMinutes: 30, barbers: [fullDay("a")] });
    expect(times(slots)).toContain("12:30");
    expect(times(slots)).not.toContain("13:00");
    expect(times(slots)).not.toContain("13:30");
    expect(times(slots)).toContain("14:00");
    expect(times(slots).at(-1)).toBe("18:30");
  });

  it("a service longer than the remaining gap is not offered before the break", () => {
    const slots = computeSlots({ ...base, durationMinutes: 45, barbers: [fullDay("a")] });
    expect(times(slots)).toContain("12:00");
    expect(times(slots)).not.toContain("12:30"); // 12:30 + 45 min > 13:00
  });

  it("a day off removes every slot", () => {
    const slots = computeSlots({
      ...base,
      durationMinutes: 30,
      barbers: [fullDay("a", { timeOff: [{ start: at("00:00"), end: at("00:00", "2027-01-05") }] })],
    });
    expect(slots).toEqual([]);
  });

  it("back-to-back bookings block exactly their time", () => {
    const slots = computeSlots({
      ...base,
      durationMinutes: 30,
      barbers: [
        fullDay("a", {
          bookings: [
            { start: at("10:00"), end: at("10:30") },
            { start: at("10:30"), end: at("11:15") },
          ],
        }),
      ],
    });
    expect(times(slots)).toContain("09:30");
    expect(times(slots)).not.toContain("10:00");
    expect(times(slots)).not.toContain("10:30");
    expect(times(slots)).not.toContain("11:00"); // overlaps 11:00-11:15
    expect(times(slots)).toContain("11:30");
  });

  it("'any barber' merges barbers and lists who is free", () => {
    const busyA = fullDay("a", { bookings: [{ start: at("09:00"), end: at("10:00") }] });
    const slots = computeSlots({ ...base, durationMinutes: 30, barbers: [busyA, fullDay("b")] });
    const nine = slots.find((s) => formatShopTime(s.start, "fr", TZ) === "09:00");
    expect(nine?.barberIds).toEqual(["b"]);
    const eleven = slots.find((s) => formatShopTime(s.start, "fr", TZ) === "11:00");
    expect(eleven?.barberIds).toEqual(["a", "b"]);
  });

  it("hides past slots today", () => {
    const slots = computeSlots({ ...base, now: at("15:10"), durationMinutes: 30, barbers: [fullDay("a")] });
    expect(times(slots)[0]).toBe("15:30");
  });

  it("respects a minimum notice", () => {
    const slots = computeSlots({ ...base, now: at("15:10"), minNoticeMinutes: 60, durationMinutes: 30, barbers: [fullDay("a")] });
    expect(times(slots)[0]).toBe("16:30");
  });

  it("works on a DST change day in a zone that has DST", () => {
    const slots = computeSlots({
      day: "2027-03-28", // Sunday: Paris jumps from 02:00 to 03:00
      timeZone: "Europe/Paris",
      now: BEFORE,
      stepMinutes: 60,
      durationMinutes: 60,
      barbers: [{ barberId: "a", periods: [{ start: 9 * 60, end: 12 * 60 }], timeOff: [], bookings: [] }],
    });
    expect(slots.map((s) => s.start.toISOString())).toEqual([
      "2027-03-28T07:00:00.000Z",
      "2027-03-28T08:00:00.000Z",
      "2027-03-28T09:00:00.000Z",
    ]);
  });

  it("no working periods means no slots", () => {
    expect(computeSlots({ ...base, durationMinutes: 30, barbers: [{ barberId: "a", periods: [], timeOff: [], bookings: [] }] })).toEqual([]);
  });
});

describe("isoWeekday", () => {
  it("Monday is 1 and Sunday is 7", () => {
    expect(isoWeekday("2027-01-04")).toBe(1);
    expect(isoWeekday("2027-01-10")).toBe(7);
    expect(isoWeekday("2027-01-08")).toBe(5); // Friday
  });
});
