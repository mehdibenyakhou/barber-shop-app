import { describe, expect, it } from "vitest";
import { cutoffChoices, isKnownTimezone, settingsFormSchema, timezoneChoices } from "@/features/settings/schemas";

const valid = {
  locale: "fr",
  name: "Mon salon",
  currency: "EUR",
  timezone: "Europe/Paris",
  defaultLocale: "ar",
  cancelCutoffMinutes: "240",
  reminderDayBefore: "on",
  reminderSameDay: "",
  loyaltyEnabled: "on",
  loyaltyStampsRequired: "8",
  loyaltyRewardFr: " Barbe offerte ",
  loyaltyRewardAr: "",
  loyaltyRewardEn: "",
  absentAfterDays: "45",
};

describe("settings form", () => {
  it("accepts a valid form and reads the checkboxes", () => {
    const parsed = settingsFormSchema.parse(valid);
    expect(parsed).toMatchObject({ currency: "EUR", cancelCutoffMinutes: 240, reminderDayBefore: true, reminderSameDay: false });
  });

  it("refuses an unsupported currency, a bad timezone or an out-of-range cutoff", () => {
    expect(settingsFormSchema.safeParse({ ...valid, currency: "XXX" }).success).toBe(false);
    expect(settingsFormSchema.safeParse({ ...valid, timezone: "Mars/Olympus" }).success).toBe(false);
    expect(settingsFormSchema.safeParse({ ...valid, cancelCutoffMinutes: "-5" }).success).toBe(false);
    expect(settingsFormSchema.safeParse({ ...valid, cancelCutoffMinutes: "20000" }).success).toBe(false);
    expect(settingsFormSchema.safeParse({ ...valid, name: "  " }).success).toBe(false);
  });

  it("reads the loyalty rules; an empty reward means the default text", () => {
    expect(settingsFormSchema.parse(valid)).toMatchObject({
      loyaltyEnabled: true, loyaltyStampsRequired: 8, loyaltyRewardFr: "Barbe offerte", loyaltyRewardAr: null, absentAfterDays: 45,
    });
    for (const bad of [{ loyaltyStampsRequired: "1" }, { loyaltyStampsRequired: "21" }, { absentAfterDays: "0" }, { loyaltyRewardFr: "x".repeat(81) }]) {
      expect(settingsFormSchema.safeParse({ ...valid, ...bad }).success).toBe(false);
    }
  });

  it("knows real timezones", () => {
    expect(isKnownTimezone("Africa/Algiers")).toBe(true);
    expect(isKnownTimezone("UTC")).toBe(true);
    expect(isKnownTimezone("'; drop table shops")).toBe(false);
  });

  it("keeps the current values in the choices", () => {
    expect(cutoffChoices(90)).toContain(90);
    expect(cutoffChoices(120).filter((m) => m === 120)).toHaveLength(1);
    expect(timezoneChoices("Asia/Tokyo")[0]).toBe("Asia/Tokyo");
    expect(timezoneChoices("Africa/Algiers")).not.toContain("Asia/Tokyo");
  });
});
