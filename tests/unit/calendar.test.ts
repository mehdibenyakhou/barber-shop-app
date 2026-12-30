import { describe, expect, it } from "vitest";
import { calendarDay, hoursRange, mergeBlocks } from "@/features/booking/calendar";

const at = (time: string, day = "2027-01-04") => new Date(`${day}T${time}:00+01:00`); // a Monday in Algiers
const base = {
  barberId: "a",
  day: "2027-01-04",
  timeZone: "Africa/Algiers",
  durationMinutes: 30,
  now: at("00:00", "2027-01-01"),
  periods: [{ start: 540, end: 720 }],
  busy: [],
};

describe("calendarDay", () => {
  it("back-to-back visits are one taken block: their number is not shown", () => {
    const { taken } = calendarDay({
      ...base,
      busy: [
        { start: at("10:30"), end: at("11:00"), dayOff: false },
        { start: at("10:00"), end: at("10:30"), dayOff: false },
      ],
    });
    expect(taken).toEqual([{ start: 600, end: 660 }]);
  });

  it("a free time is offered only where the whole service fits", () => {
    const { free } = calendarDay({ ...base, busy: [{ start: at("10:00"), end: at("11:45"), dayOff: false }] });
    // 09:45 would run into the visit; 11:45 would run past closing time.
    expect(free.map((f) => f.minute)).toEqual([540, 555, 570]);
    expect(free[0]!.start).toEqual(at("09:00"));
  });

  it("holidays over several days cover the whole day, and are not shown as taken", () => {
    const day = calendarDay({ ...base, busy: [{ start: at("12:00", "2027-01-03"), end: at("12:00", "2027-01-06"), dayOff: true }] });
    expect(day).toMatchObject({ off: [{ start: 0, end: 1440 }], taken: [], free: [] });
  });

  it("past times are not offered", () => {
    expect(calendarDay({ ...base, now: at("11:10") }).free.map((f) => f.minute)).toEqual([675, 690]);
  });

  it("another day's visit is left out", () => {
    expect(calendarDay({ ...base, busy: [{ start: at("10:00", "2027-01-05"), end: at("11:00", "2027-01-05"), dayOff: false }] }).taken).toEqual([]);
  });
});

it("merges blocks that touch, and rounds the hours shown", () => {
  expect(mergeBlocks([{ start: 30, end: 60 }, { start: 0, end: 30 }, { start: 90, end: 95 }])).toEqual([{ start: 0, end: 60 }, { start: 90, end: 95 }]);
  expect(hoursRange([{ start: 550, end: 1170 }])).toEqual({ start: 540, end: 1200 });
  expect(hoursRange([])).toEqual({ start: 540, end: 1080 });
});
