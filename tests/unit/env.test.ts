import { describe, expect, it } from "vitest";
import { isCi } from "@/lib/env";

describe("isCi", () => {
  it("detects CI from the CI variable", () => {
    expect(isCi({ CI: "true" })).toBe(true);
    expect(isCi({ CI: "1" })).toBe(true);
  });

  it("is false outside CI", () => {
    expect(isCi({})).toBe(false);
    expect(isCi({ CI: "false" })).toBe(false);
  });
});
