import { describe, expect, it } from "vitest";
import { earliestFreeStart, estimateWaits, type Interval } from "@/features/queue/wait";

const NOW = new Date("2026-12-16T09:00:00Z");
const at = (hhmm: string) => new Date(`2026-12-16T${hhmm}:00Z`);
const busy = (from: string, to: string): Interval => ({ start: at(from), end: at(to) });

describe("earliestFreeStart", () => {
  it("starts now when nothing is booked", () => {
    expect(earliestFreeStart([], NOW, 30)).toEqual(NOW);
  });

  it("fits in a gap between two bookings only when the gap is long enough", () => {
    const bookings = [busy("09:10", "09:40"), busy("10:00", "10:30")];
    // 30 min do not fit before 09:10 nor between 09:40 and 10:00: after 10:30.
    expect(earliestFreeStart(bookings, NOW, 30)).toEqual(at("10:30"));
    // 20 min fit between 09:40 and 10:00.
    expect(earliestFreeStart(bookings, NOW, 20)).toEqual(at("09:40"));
    // 10 min fit right now, before 09:10.
    expect(earliestFreeStart(bookings, NOW, 10)).toEqual(NOW);
  });

  it("ignores past bookings and handles a booking in progress", () => {
    expect(earliestFreeStart([busy("08:00", "08:30"), busy("08:45", "09:15")], NOW, 30)).toEqual(at("09:15"));
  });

  it("does not depend on the order of the busy list", () => {
    expect(earliestFreeStart([busy("10:00", "10:30"), busy("09:00", "09:45")], NOW, 30)).toEqual(at("10:30"));
  });
});

describe("estimateWaits", () => {
  it("serves the queue in order with the barber free first", () => {
    const barbers = [
      { id: "karim", busy: [busy("09:00", "09:30")] }, // busy until 09:30
      { id: "yacine", busy: [busy("09:00", "09:20")] }, // busy until 09:20
    ];
    const result = estimateWaits(NOW, barbers, [
      { id: "a", durationMinutes: 30, barberId: null },
      { id: "b", durationMinutes: 30, barberId: null },
      { id: "c", durationMinutes: 30, barberId: null },
    ]);
    expect(result.map((r) => [r.id, r.barberId, r.waitMinutes])).toEqual([
      ["a", "yacine", 20], // 09:20 with Yacine
      ["b", "karim", 30], // 09:30 with Karim
      ["c", "yacine", 50], // after a: 09:50 with Yacine
    ]);
  });

  it("works around bookings in between", () => {
    // Karim is free now but booked at 09:20; Yacine is busy until 09:45.
    const barbers = [
      { id: "karim", busy: [busy("09:20", "10:20")] },
      { id: "yacine", busy: [busy("08:30", "09:45")] },
    ];
    const result = estimateWaits(NOW, barbers, [
      { id: "short", durationMinutes: 15, barberId: null }, // fits before Karim's 09:20 booking
      { id: "long", durationMinutes: 40, barberId: null }, // Karim's gap is now 09:15-09:20: Yacine at 09:45
    ]);
    expect(result.map((r) => [r.barberId, r.startsAt])).toEqual([
      ["karim", NOW],
      ["yacine", at("09:45")],
    ]);
  });

  it("waits for the barber the client asked for", () => {
    const barbers = [
      { id: "karim", busy: [] },
      { id: "yacine", busy: [busy("09:00", "09:40")] },
    ];
    const [result] = estimateWaits(NOW, barbers, [{ id: "a", durationMinutes: 20, barberId: "yacine" }]);
    expect(result).toMatchObject({ barberId: "yacine", waitMinutes: 40 });
  });

  it("gives no estimate when the asked barber is not working", () => {
    const [result] = estimateWaits(NOW, [{ id: "karim", busy: [] }], [{ id: "a", durationMinutes: 20, barberId: "gone" }]);
    expect(result).toMatchObject({ startsAt: null, waitMinutes: null });
  });
});
