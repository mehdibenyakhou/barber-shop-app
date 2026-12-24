import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { addWalkInAction, removeWalkInAction, startWalkInAction } from "@/features/queue/actions";
import { loadBusyFromNow, loadWaitingWalkIns } from "@/features/queue/queries";
import { estimateWaits } from "@/features/queue/wait";
import { loadBookingCatalogue } from "@/features/booking/queries";
import { serviceName } from "@/features/catalogue/schemas";
import type { Locale } from "@/i18n/routing";
import { formatShopTime } from "@/lib/dates";
import { requireStaff } from "@/lib/auth/session";

type Search = { done?: string; error?: string };
const DONE = ["added", "started", "removed"] as const;
const ERRORS = ["form", "phone", "taken", "unexpected"] as const;

const select = "min-h-11 min-w-0 rounded-md border border-neutral-300 px-3 py-2";

async function Queue({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  await connection(); // the wait depends on "now"
  const t = await getTranslations("Queue");
  const locale = (await getLocale()) as Locale;
  const { shop, services, barbers } = await loadBookingCatalogue();
  const now = new Date();
  const [queue, busy] = await Promise.all([loadWaitingWalkIns(shop.id), loadBusyFromNow(shop.id, now)]);

  const estimates = estimateWaits(
    now,
    barbers.map((b) => ({ id: b.id, busy: busy.filter((i) => i.barberId === b.id) })),
    queue.map((w) => ({ id: w.id, durationMinutes: w.service.duration_minutes, barberId: w.barberId })),
  );
  const barberName = (id: string | null) => barbers.find((b) => b.id === id)?.display_name ?? "";
  const done = DONE.find((d) => d === search.done);
  const error = ERRORS.find((e) => e === search.error);

  return (
    <>
      {done ? (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-900">
          {t(`done.${done}`)}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {t(`error.${error}`)}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="flex flex-col gap-3" aria-labelledby="queue-title">
          <h2 id="queue-title" className="sr-only">
            {t("title")}
          </h2>
          {queue.length === 0 ? (
            <p className="text-sm text-neutral-600" data-testid="queue-empty">
              {t("empty")}
            </p>
          ) : (
            <ol className="flex flex-col gap-3">
              {queue.map((w, i) => {
                const estimate = estimates[i]!;
                return (
                  <li key={w.id} className="choice-card flex flex-wrap items-center gap-4" data-testid="walk-in">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold/15 font-semibold text-gold-light">
                      {i + 1}
                    </span>
                    <div className="flex min-w-40 flex-1 flex-col">
                      <span className="font-medium">{w.clientName}</span>
                      <span className="text-sm text-neutral-600">
                        {serviceName(w.service, locale)}
                        {w.clientPhone ? (
                          <>
                            {" · "}
                            <a href={`tel:${w.clientPhone}`} className="link" dir="ltr">
                              {w.clientPhone}
                            </a>
                          </>
                        ) : null}
                      </span>
                    </div>
                    <div className="flex flex-col text-sm" data-testid="wait">
                      {estimate.waitMinutes === null ? (
                        <span className="text-amber-900">{t("noEstimate")}</span>
                      ) : (
                        <>
                          <span className="font-semibold text-gold-light">
                            {estimate.waitMinutes === 0 ? t("waitNow") : t("wait", { minutes: estimate.waitMinutes })}
                            {estimate.startsAt && estimate.waitMinutes > 0 ? (
                              <span className="font-normal text-neutral-600"> · {formatShopTime(estimate.startsAt, locale, shop.timezone)}</span>
                            ) : null}
                          </span>
                          <span className="text-neutral-600">{t("with", { name: barberName(estimate.barberId) })}</span>
                        </>
                      )}
                    </div>
                    <form action={startWalkInAction} className="flex max-w-full items-center gap-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={w.id} />
                      <select
                        name="barberId"
                        aria-label={t("barber")}
                        defaultValue={w.barberId ?? estimate.barberId ?? "any"}
                        className={`${select} text-sm`}
                      >
                        <option value="any">{t("anyBarber")}</option>
                        {barbers.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.display_name}
                          </option>
                        ))}
                      </select>
                      <button type="submit" className="btn btn-primary btn-sm shrink-0">
                        {t("start")}
                      </button>
                    </form>
                    <form action={removeWalkInAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={w.id} />
                      <button type="submit" className="link-danger text-sm">
                        {t("left")}
                      </button>
                    </form>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <form action={addWalkInAction} className="choice-card flex flex-col gap-3 self-start" aria-labelledby="add-title">
          <h2 id="add-title" className="font-semibold">
            {t("addTitle")}
          </h2>
          <input type="hidden" name="locale" value={locale} />
          <label className="flex flex-col gap-1 text-sm">
            {t("clientName")}
            <input name="clientName" required maxLength={120} className={select} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("clientPhone")}
            <input name="clientPhone" type="tel" inputMode="tel" dir="ltr" className={select} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("service")}
            <select name="serviceId" required className={select}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {serviceName(s, locale)} · {s.duration_minutes} min
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("barber")}
            <select name="barberId" defaultValue="any" className={select}>
              <option value="any">{t("anyBarber")}</option>
              {barbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.display_name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-primary">
            {t("add")}
          </button>
        </form>
      </div>
    </>
  );
}

export default async function QueuePage({ searchParams }: PageProps<"/[locale]/staff/queue">) {
  await requireStaff();
  const t = await getTranslations("Queue");
  return (
    <main className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-neutral-600">{t("intro")}</p>
      </div>
      <Suspense fallback={<p className="text-sm text-neutral-500">…</p>}>
        <Queue searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </main>
  );
}
