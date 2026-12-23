import { getLocale, getTranslations } from "next-intl/server";
import { markReadAction } from "@/features/notifications/actions";
import { notificationText, type AppNotification } from "@/features/notifications/format";
import { Link } from "@/i18n/navigation";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { NotificationBell } from "./notification-bell";

async function loadLatest(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, payload, read_at, created_at")
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(30);
  return (data ?? []) as AppNotification[];
}

/** The bell for signed-in users. Reads the session: render inside <Suspense>. */
export async function NotificationsSlot() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const [shop, latest, locale] = await Promise.all([getShop(profile.shopId), loadLatest(profile.id), getLocale()]);
  return <NotificationBell userId={profile.id} locale={locale} timeZone={shop.timezone} initial={latest} />;
}

/** The latest unread reminder of a visit that hasn't started yet. */
async function loadUpcomingReminder(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, payload, read_at, created_at")
    .eq("recipient_id", userId)
    .in("kind", ["reminder_day_before", "reminder_same_day"])
    .is("read_at", null)
    .gt("payload->>starts_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  return (data ?? [])[0] as AppNotification | undefined;
}

/** The latest unread "we miss you" reminder, unless the client has booked since. */
async function loadAbsentReminder(userId: string) {
  const supabase = await createClient();
  const [{ data }, { count }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, kind, payload, read_at, created_at")
      .eq("recipient_id", userId)
      .eq("kind", "absent_client")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(1),
    supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("client_profile_id", userId)
      .eq("status", "booked")
      .gt("starts_at", new Date().toISOString()),
  ]);
  return count ? undefined : ((data ?? [])[0] as AppNotification | undefined);
}

/** Clients: banner for an unread reminder (upcoming visit, or long absence). Render inside <Suspense>. */
export async function ReminderBanner() {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "client") return null;
  const reminder = (await loadUpcomingReminder(profile.id)) ?? (await loadAbsentReminder(profile.id));
  if (!reminder) return null;

  const [shop, locale, t] = await Promise.all([getShop(profile.shopId), getLocale(), getTranslations("Notifications")]);
  const text = notificationText(reminder, locale, shop.timezone);
  const dismiss = markReadAction.bind(null, reminder.id);
  return (
    <div className="wrap relative z-10 flex flex-wrap items-center justify-between gap-3 border-y border-line bg-surface py-3 text-sm" role="status" data-testid="reminder-banner">
      <span>{t(text.key, text.values)}</span>
      <div className="flex gap-2">
        {reminder.kind === "absent_client" ? (
          <Link href="/book" className="btn btn-primary btn-sm">
            {t("bookAgain")}
          </Link>
        ) : null}
        <form action={dismiss}>
          <button type="submit" className="btn btn-secondary btn-sm">
            {t("dismiss")}
          </button>
        </form>
      </div>
    </div>
  );
}
