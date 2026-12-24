import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { serviceName } from "@/features/catalogue/schemas";
import { confirmAppointmentAction, setStatusAction } from "@/features/schedule/actions";
import { loadSchedule, loadVisibleBarbers, type ScheduleAppointment } from "@/features/schedule/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getShop, requireStaff } from "@/lib/auth/session";
import { addDays, formatShopDateTime, formatShopTime, isDayKey, parseShopDateTime, shopDayKey, weekStart } from "@/lib/dates";

type Search = { day?: string; view?: string; done?: string; error?: string };

const statusStyle: Record<ScheduleAppointment["status"], string> = {
  booked: "border-neutral-300 bg-surface",
  done: "border-green-300 bg-green-50",
  cancelled: "border-line bg-neutral-50 text-neutral-500 line-through",
  no_show: "border-amber-300 bg-amber-50",
};

export default async function SchedulePage({ searchParams }: PageProps<"/[locale]/staff">) {
  const search = (await searchParams) as Search;
  await connection(); // "today" is per request
  const t = await getTranslations("Staff");
  const locale = (await getLocale()) as Locale;
  const profile = await requireStaff();
  const isOwner = profile.role === "owner";
  const now = new Date();
  const shop = await getShop(profile.shopId);
  const barbers = await loadVisibleBarbers(profile);
  if (barbers.length === 0) return <p className="text-sm text-neutral-600">{t("noBarber")}</p>;

  const today = shopDayKey(now, shop.timezone);
  const day = isDayKey(search.day) ? search.day : today;
  const view = search.view === "week" ? "week" : "day";
  const firstDay = view === "week" ? weekStart(day) : day;
  const days = view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(firstDay, i)) : [day];
  const appointments = await loadSchedule({ timeZone: shop.timezone, firstDay, days: days.length, barberIds: barbers.map((b) => b.id) });

  const step = view === "week" ? 7 : 1;
  const query = (d: string, v = view) => `/staff?day=${d}${v === "week" ? "&view=week" : ""}`;
  const back = `/${locale}${query(day)}`;
  const dayTitle = (d: string) =>
    formatShopDateTime(parseShopDateTime(d, "12:00", shop.timezone), locale, shop.timezone, { weekday: "long", day: "numeric", month: "long" });
  const barberName = (id: string) => barbers.find((b) => b.id === id)?.display_name ?? "";

  const confirmForm = (id: string, confirmed: "yes" | "no") => (
    <form action={confirmAppointmentAction}>
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="confirmed" value={confirmed} />
      <button type="submit" className={`btn btn-sm ${confirmed === "yes" ? "btn-secondary" : "btn-ghost"}`}>
        {confirmed === "yes" ? t("confirm") : t("unconfirm")}
      </button>
    </form>
  );

  const card = (a: ScheduleAppointment, showBarber: boolean) => (
    <article key={a.id} className={`flex flex-col gap-1 rounded-md border p-2 text-sm ${statusStyle[a.status]}`} data-testid="appointment">
      <p className="font-medium">
        {formatShopTime(a.startsAt, locale, shop.timezone)}–{formatShopTime(a.endsAt, locale, shop.timezone)}
        {showBarber ? ` · ${barberName(a.barberId)}` : ""}
      </p>
      <p>{a.service ? serviceName(a.service, locale) : ""}</p>
      <p>
        <Link href={`/staff/clients/${a.clientId}`} className="link" data-testid="client-link">
          {a.clientName}
        </Link>
        {a.clientPhone ? (
          <>
            {" · "}
            <a href={`tel:${a.clientPhone}`} className="link" dir="ltr">
              {a.clientPhone}
            </a>
          </>
        ) : null}
        {a.online ? <span className="text-xs text-neutral-500"> · {t("online")}</span> : null}
        {a.hasAccount ? null : <span className="text-xs text-neutral-500"> · {t("noAccount")}</span>}
      </p>
      <p className="text-xs text-neutral-600" data-testid="appointment-status">{t(`status.${a.status}`)}</p>
      {a.status === "booked" && a.confirmed ? (
        <p className="text-xs text-neutral-600" data-testid="confirmation">
          {a.confirmed.byName
            ? t("confirmed", {
                name: a.confirmed.byName,
                when: formatShopDateTime(a.confirmed.at, locale, shop.timezone, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
              })
            : t("confirmedShort")}
        </p>
      ) : null}
      {a.status === "booked" && !a.confirmed && a.startsAt > now ? (
        <div className="flex flex-wrap items-center gap-2" data-testid="confirmation">
          <span className="text-xs font-medium text-gold-light">{t("toConfirm")}</span>
          {a.clientPhone ? (
            <a href={`tel:${a.clientPhone}`} className="btn btn-primary btn-sm">
              {t("call")}
            </a>
          ) : null}
          {confirmForm(a.id, "yes")}
        </div>
      ) : null}
      {a.paid ? (
        <p className="text-xs text-gold-light" data-testid="paid">
          {t("paid")}
        </p>
      ) : null}
      {a.status === "cancelled" ? null : (
        <div className="flex flex-wrap gap-2">
          {isOwner && !a.paid && (a.status === "booked" || a.status === "done") ? (
            <Link
              href={`/staff/checkout/${a.id}?back=${encodeURIComponent(back)}`}
              className="btn btn-primary btn-sm"
            >
              {t("checkout")}
            </Link>
          ) : null}
          {(a.paid ? [] : a.status === "booked" ? (["done", "no_show"] as const) : (["booked"] as const)).map((status) => (
            <form key={status} action={setStatusAction}>
              <input type="hidden" name="back" value={back} />
              <input type="hidden" name="id" value={a.id} />
              <input type="hidden" name="status" value={status} />
              <button type="submit" className="btn btn-secondary btn-sm">
                {status === "done" ? t("markDone") : status === "no_show" ? t("markNoShow") : t("undo")}
              </button>
            </form>
          ))}
          {a.status === "booked" && a.confirmed && a.startsAt > now ? confirmForm(a.id, "no") : null}
          {isOwner && a.status === "booked" && !a.paid ? (
            // A cancelled visit cannot be restored: ask before sending. One panel open at a time.
            <details name="cancel-visit" className="open:basis-full">
              <summary className="btn btn-ghost btn-sm">{t("cancel")}</summary>
              <form action={setStatusAction} className="mt-2 flex flex-col items-start gap-2">
                <input type="hidden" name="back" value={back} />
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="status" value="cancelled" />
                <p className="text-xs text-neutral-600">{t("cancelWarning")}</p>
                <button type="submit" className="btn btn-danger btn-sm">
                  {t("cancelConfirm")}
                </button>
              </form>
            </details>
          ) : null}
        </div>
      )}
    </article>
  );

  return (
    <main className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={query(addDays(day, -step))} className="chip" aria-label={t("previous")}>
          ‹
        </Link>
        <Link href={query(today)} className="chip">
          {t("today")}
        </Link>
        <Link href={query(addDays(day, step))} className="chip" aria-label={t("next")}>
          ›
        </Link>
        <span className="mx-2 font-medium">{view === "week" ? `${dayTitle(days[0]!)} – ${dayTitle(days[6]!)}` : dayTitle(day)}</span>
        <Link href={query(day, "day")} aria-current={view === "day" ? "page" : undefined} className={`chip ${view === "day" ? "chip-active" : ""}`}>
          {t("dayView")}
        </Link>
        <Link href={query(day, "week")} aria-current={view === "week" ? "page" : undefined} className={`chip ${view === "week" ? "chip-active" : ""}`}>
          {t("weekView")}
        </Link>
      </div>

      {search.done ? (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-900">
          {search.done === "saved" ? t("saved") : search.done === "paid" ? t("paidDone") : t("updated")}
        </p>
      ) : null}
      {search.error ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {search.error === "confirm" ? t("errorConfirm") : t("errorStatus")}
        </p>
      ) : null}

      {view === "day" ? (
        // One column per barber, side by side (scrolls sideways on a phone).
        <div className="flex gap-3 overflow-x-auto pb-2">
          {barbers.map((b) => {
            const own = appointments.filter((a) => a.barberId === b.id);
            return (
              <section key={b.id} className="flex w-64 shrink-0 flex-col gap-2" data-testid="barber-column">
                <h2 className="section-title">{b.display_name}</h2>
                {own.length === 0 ? <p className="text-sm text-neutral-500">{t("empty")}</p> : own.map((a) => card(a, false))}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {days.map((d) => {
            const ofDay = appointments.filter((a) => shopDayKey(a.startsAt, shop.timezone) === d);
            return (
              <section key={d} className="flex flex-col gap-2" data-testid="week-day">
                <h2 className="section-title">
                  <Link href={query(d, "day")}>{dayTitle(d)}</Link>
                </h2>
                {ofDay.length === 0 ? (
                  <p className="text-sm text-neutral-500">{t("empty")}</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-3">{ofDay.map((a) => card(a, barbers.length > 1))}</div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
