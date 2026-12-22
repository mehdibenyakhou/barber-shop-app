import { describe, expect, it } from "vitest";
import { canRemind, daysSince } from "@/features/loyalty/absence";
import { cardProgress } from "@/features/loyalty/card";

describe("card progress", () => {
  it("counts the stamps still missing", () => {
    expect(cardProgress(3, 10)).toEqual({ stamps: 3, required: 10, missing: 7, extra: 0, full: false });
    expect(cardProgress(0, 10)).toMatchObject({ stamps: 0, missing: 10, full: false });
  });

  it("is full at the required number and keeps extra stamps apart", () => {
    expect(cardProgress(10, 10)).toMatchObject({ stamps: 10, missing: 0, extra: 0, full: true });
    expect(cardProgress(12, 10)).toMatchObject({ stamps: 10, extra: 2, full: true });
  });
});

describe("absence", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  it("counts whole days", () => {
    expect(daysSince(new Date("2026-11-22T13:00:00Z"), now)).toBe(29);
    expect(daysSince(new Date("2026-11-22T12:00:00Z"), now)).toBe(30);
  });
  it("allows one reminder a week", () => {
    expect(canRemind(null, now)).toBe(true);
    expect(canRemind(new Date("2026-12-16T12:00:00Z"), now)).toBe(false);
    expect(canRemind(new Date("2026-12-15T12:00:00Z"), now)).toBe(true);
  });
});
