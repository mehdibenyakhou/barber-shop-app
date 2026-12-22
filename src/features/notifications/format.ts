export type NotificationKind =
  | "booking_new"
  | "booking_cancelled"
  | "booking_moved"
  | "low_stock"
  | "reminder_day_before"
  | "reminder_same_day"
  | "absent_client";

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  payload: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

export type NotificationText = { key: NotificationKind; values: Record<string, string | number> };

const str = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * The translation key and values of a notification, in the reader's language and the
 * shop time zone. Times use a 24-hour clock.
 */
export function notificationText(n: Pick<AppNotification, "kind" | "payload">, locale: string, timeZone: string): NotificationText {
  const p = n.payload;
  const intl = locale === "ar" ? "ar-DZ" : locale === "en" ? "en-GB" : "fr-DZ";
  const when = (iso: unknown) =>
    typeof iso === "string"
      ? new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(new Date(iso))
      : "";
  const time = (iso: unknown) =>
    typeof iso === "string" ? new Intl.DateTimeFormat(intl, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(new Date(iso)) : "";
  const service = str(p[`service_${locale}`]) || str(p.service_fr);

  switch (n.kind) {
    case "low_stock":
      return { key: n.kind, values: { product: str(p.product_name), quantity: Number(p.quantity ?? 0) } };
    case "absent_client":
      return { key: n.kind, values: { shop: str(p.shop_name) } };
    case "booking_moved":
      return { key: n.kind, values: { client: str(p.client_name), service, when: when(p.starts_at), before: when(p.previous_starts_at) } };
    case "reminder_same_day":
      return { key: n.kind, values: { service, barber: str(p.barber_name), time: time(p.starts_at) } };
    case "reminder_day_before":
      return { key: n.kind, values: { service, barber: str(p.barber_name), when: when(p.starts_at) } };
    default:
      return { key: n.kind, values: { client: str(p.client_name), service, when: when(p.starts_at) } };
  }
}

/** Where a click on the notification leads. */
export function notificationHref(kind: NotificationKind): string {
  if (kind === "low_stock") return "/owner/products";
  if (kind === "reminder_day_before" || kind === "reminder_same_day") return "/my-bookings";
  if (kind === "absent_client") return "/book";
  return "/staff";
}
