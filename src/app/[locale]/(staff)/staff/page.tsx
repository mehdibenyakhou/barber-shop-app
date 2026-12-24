import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { GridLegend, place, TimeGrid } from "@/components/calendar/time-grid";
import { blockOnDay, hoursRange } from "@/features/booking/calendar";
import { loadCalendar, nextDays } from "@/features/booking/queries";
import { serviceName } from "@/features/catalogue/schemas";
import { confirmAppointmentAction, setStatusAction } from "@/features/schedule/actions";
import { loadSchedule, loadVisibleBarbers, type ScheduleAppointment } from "@/features/schedule/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getShop, requireStaff } from "@/lib/auth/session";
import { addDays, formatShopDateTime, formatShopTime, isDayKey, parseShopDateTime, shopDayKey, weekStart } from "@/lib/dates";

type Search = { day?: string; view?: string; barber?: string; done?: string; error?: string };

const statusStyle: Record<ScheduleAppointment["status"], string> = {
  booked: "border-neutral-300 bg-surface",
  done: "border-green-300 bg-green-50",
  cancelled: "border-line bg-neutral-50 text-neutral-500 line-through",
  no_show: "border-amber-300 bg-amber-50",
};

/** Colour of a visit on the calendar; its state is also written in the details. */
const blockStyle = {
  toConfirm: "border-gold bg-amber-50 text-amber-900",
  confirmed: "border-neutral-500 bg-neutral-300 text-neutral-900",
  done: "border-green-300 bg-green-50 text-green-900",
  noShow: "border-red-300 bg-surface text-red-700",
};

function blockKind(a: ScheduleAppointment): keyof typeof blockStyle {
  if (a.status === "done") return "done";
  if (a.status === "no_show") return "noShow";
  return a.confirmed ? "confirmed" : "toConfirm";
}

/** Times are free by the quarter of an hour; the service is chosen next. */
const FREE_MINUTES = 15;

export default async function SchedulePage({ searchParams }: PageProps<"/[locale]/staff">) {
  const search = (await searchParams) as Search;
  await connection(); // "today" is per request
  const t = await getTranslations("Staff");
  const tCalendar = await getTranslations("Calendar");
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
  // The day shows every barber; the week, one of them.
  const weekBarber = barbers.find((b) => b.id === search.barber) ?? barbers[0]!;
  const barberIds = view === "week" ? [weekBarber.id] : barbers.map((b) => b.id);
  const [appointments, calendar] = await Promise.all([
    loadSchedule({ timeZone: shop.timezone, firstDay, days: days.length, barberIds }),
    loadCalendar({ shop: { id: profile.shopId, timezone: shop.timezone }, days, barberIds, durationMinutes: FREE_MINUTES, now }),
  ]);

  const step = view === "week" ? 7 : 1;
  const query = (d: string, v = view, barber = weekBarber.id) =>
    `/staff?day=${d}${v === "week" ? `&view=week${barbers.length > 1 ? `&barber=${barber}` : ""}` : ""}`;
  const back = `/${locale}${query(day)}`;
  const dayTitle = (d: string) =>
    formatShopDateTime(parseShopDateTime(d, "12:00", shop.timezone), locale, shop.timezone, { weekday: "long", day: "numeric", month: "long" });
  const barberName = (id: string) => barbers.find((b) => b.id === id)?.display_name ?? "";

  // A cancelled visit gives its time back: it is listed under the calendar.
  const active = appointments.filter((a) => a.status !== "cancelled");
  const cancelled = appointments.filter((a) => a.status === "cancelled");
  const bookableDays = new Set(nextDays(now, shop.timezone, shop.booking_days_ahead));
  const columns = calendar.map((c) => {
    const own = active.filter((a) => a.barberId === c.barberId && shopDayKey(a.startsAt, shop.timezone) === c.day);
    return {
      ...c,
      visits: own.map((visit) => ({
        visit,
        block: blockOnDay({ start: visit.startsAt, end: visit.endsAt }, c.day, shop.timezone)!,
        // After a no-show the time can be given again: both stay visible, side by side.
        shared: own.some(
          (o) => o !== visit && (o.status === "no_show") !== (visit.status === "no_show") && o.startsAt < visit.endsAt && visit.startsAt < o.endsAt,
        ),
      })),
    };
  });
  const hours = hoursRange(columns.flatMap((c) => [...c.open, ...c.visits.map((v) => v.block)]));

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

      {view === "week" && barbers.length > 1 ? (
        <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label={t("barberWeek")}>
          {barbers.map((b) => (
            <Link
              key={b.id}
              href={query(day, "week", b.id)}
              aria-current={b.id === weekBarber.id ? "page" : undefined}
              className={`chip ${b.id === weekBarber.id ? "chip-active" : ""}`}
            >
              {b.display_name}
            </Link>
          ))}
        </nav>
      ) : null}

      <GridLegend
        items={[
          { label: tCalendar("free"), swatch: "border-line-strong bg-neutral-100" },
          { label: t("toConfirm"), swatch: blockStyle.toConfirm },
          { label: t("confirmedShort"), swatch: blockStyle.confirmed },
          { label: t("status.done"), swatch: blockStyle.done },
          { label: t("status.no_show"), swatch: blockStyle.noShow },
        ]}
      />

      <TimeGrid
        label={view === "week" ? weekBarber.display_name : dayTitle(day)}
        size="wide"
        testId={view === "week" ? "week-day" : "barber-column"}
        hours={hours}
        columns={columns.map(({ visits, ...c }) => ({
          key: view === "week" ? c.day : c.barberId,
          current: view === "week" && c.day === (days.includes(today) ? today : day),
          open: c.open,
          off: c.off,
          title:
            view === "week" ? (
              <Link href={query(c.day, "day")}>{dayTitle(c.day)}</Link>
            ) : (
              <bdi className="truncate">{barberName(c.barberId)}</bdi>
            ),
          children: (
            <>
              {bookableDays.has(c.day)
                ? c.free.map(({ minute, start }) => {
                    const time = formatShopTime(start, locale, shop.timezone);
                    return (
                      <Link
                        key={minute}
                        href={`/staff/new?barber=${c.barberId}&day=${c.day}&time=${start.toISOString()}`}
                        prefetch={false}
                        aria-label={`${t("newAt", { time })}, ${barberName(c.barberId)}`}
                        data-testid="free-time"
                        className="absolute inset-x-1 p-px"
                        style={place({ start: minute, end: minute + FREE_MINUTES }, hours)}
                      >
                        <span className="grid h-full place-items-center rounded-md border border-line-strong bg-surface text-xs text-gold-light tabular-nums hover:bg-gold hover:text-ink">
                          {time}
                        </span>
                      </Link>
                    );
                  })
                : null}
              {visits.map(({ visit: a, block, shared }, i) => (
                <button
                  key={a.id}
                  type="button"
                  popoverTarget={`visit-${a.id}`}
                  data-testid="appointment-block"
                  data-first={i === 0 ? "" : undefined}
                  className={`absolute flex cursor-pointer flex-col items-start overflow-hidden rounded-md border border-s-4 px-1.5 py-0.5 text-start text-xs leading-4 hover:brightness-125 ${blockStyle[blockKind(a)]} ${
                    shared ? (a.status === "no_show" ? "start-1/2 end-1" : "start-1 end-1/2") : "inset-x-1"
                  }`}
                  style={place(block, hours)}
                >
                  <span className="max-w-full truncate font-semibold">
                    <span className="tabular-nums">{formatShopTime(a.startsAt, locale, shop.timezone)}</span> <bdi>{a.clientName}</bdi>
                  </span>
                  <span className="max-w-full truncate">{a.service ? serviceName(a.service, locale) : ""}</span>
                </button>
              ))}
            </>
          ),
        }))}
      />

      {/* The details open over the calendar, with what this person may do. */}
      {active.map((a) => (
        <div
          key={a.id}
          id={`visit-${a.id}`}
          popover="auto"
          className="m-auto max-h-[85svh] w-[min(24rem,calc(100vw-2rem))] overflow-auto rounded-xl border border-line-strong bg-surface p-4 text-foreground backdrop:bg-black/70"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="font-medium first-letter:uppercase">{dayTitle(shopDayKey(a.startsAt, shop.timezone))}</p>
            <button type="button" popoverTarget={`visit-${a.id}`} popoverTargetAction="hide" className="btn btn-ghost btn-sm">
              {t("close")}
            </button>
          </div>
          {card(a, barbers.length > 1)}
        </div>
      ))}

      {cancelled.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="section-title">{t("cancelled")}</h2>
          <div className="grid gap-2 sm:grid-cols-3">{cancelled.map((a) => card(a, barbers.length > 1))}</div>
        </section>
      ) : null}
    </main>
  );
}
