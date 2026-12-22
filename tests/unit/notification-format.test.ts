import { describe, expect, it } from "vitest";
import { notificationHref, notificationText } from "@/features/notifications/format";

const payload = {
  client_name: "Sofiane", service_fr: "Coupe", service_ar: "قصة شعر", service_en: "Haircut",
  barber_name: "Karim", starts_at: "2026-12-17T09:30:00Z", previous_starts_at: "2026-12-16T13:00:00Z",
};

describe("notification text", () => {
  it("uses the reader's language and the shop time zone, 24-hour clock", () => {
    const fr = notificationText({ kind: "booking_new", payload }, "fr", "Africa/Algiers");
    expect(fr.key).toBe("booking_new");
    expect(fr.values).toMatchObject({ client: "Sofiane", service: "Coupe" });
    expect(String(fr.values.when)).toContain("10:30");
    expect(notificationText({ kind: "booking_new", payload }, "en", "Africa/Algiers").values.service).toBe("Haircut");
    expect(notificationText({ kind: "booking_new", payload }, "ar", "Africa/Algiers").values.service).toBe("قصة شعر");
  });

  it("shows the old and new time of a moved booking", () => {
    const text = notificationText({ kind: "booking_moved", payload }, "fr", "Africa/Algiers");
    expect(String(text.values.when)).toContain("10:30");
    expect(String(text.values.before)).toContain("14:00");
  });

  it("gives the time only for a same-day reminder, and product details for low stock", () => {
    expect(notificationText({ kind: "reminder_same_day", payload }, "fr", "Africa/Algiers").values).toEqual({ service: "Coupe", barber: "Karim", time: "10:30" });
    expect(notificationText({ kind: "low_stock", payload: { product_name: "Gel", quantity: 2 } }, "fr", "Africa/Algiers").values).toEqual({ product: "Gel", quantity: 2 });
  });

  it("links each kind to the right page", () => {
    expect(notificationHref("low_stock")).toBe("/owner/products");
    expect(notificationHref("reminder_day_before")).toBe("/my-bookings");
    expect(notificationHref("booking_cancelled")).toBe("/staff");
    expect(notificationHref("absent_client")).toBe("/book");
  });
});
