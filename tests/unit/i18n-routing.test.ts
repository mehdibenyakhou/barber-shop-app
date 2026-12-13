import { describe, expect, it } from "vitest";
import { isRtl, routing, textDirection } from "@/i18n/routing";

describe("i18n routing", () => {
  it("defaults to French", () => {
    expect(routing.defaultLocale).toBe("fr");
  });

  it("is right-to-left only for Arabic", () => {
    expect(isRtl("ar")).toBe(true);
    expect(isRtl("fr")).toBe(false);
    expect(textDirection("ar")).toBe("rtl");
    expect(textDirection("en")).toBe("ltr");
  });
});
