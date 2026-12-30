import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { Field } from "@/components/ui/field";
import { serviceName } from "@/features/catalogue/schemas";
import { addNoteAction, deleteNoteAction, resetClientPasswordAction, updateClientAction } from "@/features/clients/actions";
import { loadClient, loadHistory, loadNotes, totalSpent } from "@/features/clients/queries";
import { StaffPhoneCheck } from "@/features/phone/components/staff-phone-check";
import { redeemRewardAction } from "@/features/loyalty/actions";
import { loadCard } from "@/features/loyalty/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getShop, requireStaff } from "@/lib/auth/session";
import { formatShopDateTime } from "@/lib/dates";
import { formatMoney, money } from "@/lib/money";

type Search = { done?: string; error?: string };

const doneKeys = ["saved", "note", "noteDeleted", "reward", "password", "phone", "phoneUndone"] as const;
const errorKeys = ["form", "phoneTaken", "note", "reward", "password", "phone"] as const;

export default async function ClientFilePage({ params, searchParams }: PageProps<"/[locale]/staff/clients/[id]">) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const search = (await searchParams) as Search;
  const t = await getTranslations("Clients");
  const tStaff = await getTranslations("Staff");
  const tLoyalty = await getTranslations("Loyalty");
  const locale = (await getLocale()) as Locale;
  const profile = await requireStaff();
  const isOwner = profile.role === "owner";
  const [client, shop] = await Promise.all([loadClient(id), getShop(profile.shopId)]);
  if (!client) notFound();
  const [notes, history, card] = await Promise.all([loadNotes(id), loadHistory(id), loadCard(id)]);
  const done = doneKeys.find((k) => k === search.done);
  const error = errorKeys.find((k) => k === search.error);
  const visits = history.filter((v) => v.status === "done").length;
  const when = (d: Date) =>
    formatShopDateTime(d, locale, shop.timezone, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href="/staff/clients" className="link text-sm">
          {t("back")}
        </Link>
        <h1 className="text-xl font-semibold">{client.fullName}</h1>
        <p className="text-sm text-neutral-600">
          {client.phone ? (
            <a href={`tel:${client.phone}`} className="link" dir="ltr">
              {client.phone}
            </a>
          ) : null}
          {client.guestPhoneOnly ? ` · ${t("guestPhone")}` : ""}
          {client.hasAccount ? ` · ${t("hasAccount")}` : ""}
        </p>
        {client.hasAccount ? (
          <Link href={`/staff/new?client=${client.id}`} className="btn btn-secondary btn-sm mt-2 self-start">
            {tStaff("bookForClient")}
          </Link>
        ) : null}
      </div>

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

      {client.account ? <StaffPhoneCheck clientId={client.id} {...client.account} /> : null}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="choice-card">
          <dt className="text-xs text-neutral-600">{t("visits")}</dt>
          <dd className="text-lg font-semibold" data-testid="visit-count">{visits}</dd>
        </div>
        {isOwner ? (
          <div className="choice-card">
            <dt className="text-xs text-neutral-600">{t("totalSpent")}</dt>
            <dd className="text-lg font-semibold" data-testid="total-spent">
              {formatMoney(money(totalSpent(history), shop.currency), locale)}
            </dd>
          </div>
        ) : null}
        {card?.rules.enabled ? (
          <div className="choice-card">
            <dt className="text-xs text-neutral-600">{tLoyalty("title")}</dt>
            <dd className="text-lg font-semibold" dir="ltr" data-testid="client-stamps">
              {card.progress.stamps}/{card.progress.required}
              {card.progress.extra > 0 ? ` +${card.progress.extra}` : ""}
            </dd>
          </div>
        ) : null}
      </dl>

      {isOwner && card?.rules.enabled && card.progress.full ? (
        <form action={redeemRewardAction} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold/50 bg-surface p-3 text-sm">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="clientId" value={client.id} />
          <span>{tLoyalty("staffFull", { reward: card.rules.reward[locale] ?? tLoyalty("defaultReward") })}</span>
          <button type="submit" className="btn btn-primary btn-sm">
            {tLoyalty("redeem")}
          </button>
        </form>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="section-title">{t("notes")}</h2>
        <form action={addNoteAction} className="flex flex-col gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="clientId" value={client.id} />
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("newNote")}</span>
            <textarea name="body" required maxLength={2000} rows={3} className="rounded-md border border-neutral-300 px-3 py-2" />
          </label>
          <button type="submit" className="btn btn-primary self-start">
            {t("addNote")}
          </button>
        </form>
        {notes.length === 0 ? (
          <p className="text-sm text-neutral-500">{t("noNotes")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {notes.map((n) => (
              <li key={n.id} className="choice-card text-sm" data-testid="note">
                <p className="whitespace-pre-line">{n.body}</p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                  <span>
                    {n.authorName ?? ""} · {when(n.createdAt)}
                  </span>
                  {n.authorId === profile.id || isOwner ? (
                    <form action={deleteNoteAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="clientId" value={client.id} />
                      <input type="hidden" name="id" value={n.id} />
                      <button type="submit" className="link-danger">
                        {t("deleteNote")}
                      </button>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="section-title">{t("history")}</h2>
        {history.length === 0 ? (
          <p className="text-sm text-neutral-500">{t("noHistory")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface text-sm">
            {history.map((v) => (
              <li key={v.id} className="flex flex-wrap justify-between gap-2 p-3" data-testid="visit">
                <span>
                  {when(v.startsAt)} · {serviceName(v.service, locale)} · {v.barberName}
                </span>
                <span className="text-neutral-600">
                  {tStaff(`status.${v.status}`)}
                  {isOwner && v.priceAmount !== null ? ` · ${formatMoney(money(v.priceAmount, shop.currency), locale)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isOwner ? (
        <section className="flex flex-col gap-3">
          <h2 className="section-title">{t("edit")}</h2>
          <form action={updateClientAction} className="flex max-w-md flex-col gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={client.id} />
            <Field label={t("fullName")} name="fullName" required maxLength={120} defaultValue={client.fullName} />
            <Field label={t("phone")} name="phone" type="tel" dir="ltr" maxLength={30} defaultValue={client.guestPhoneOnly ? "" : (client.phone ?? "")} />
            <Field label={t("email")} name="email" type="email" dir="ltr" maxLength={200} defaultValue={client.email ?? ""} />
            <button type="submit" className="btn btn-primary self-start">
              {t("save")}
            </button>
          </form>
        </section>
      ) : null}

      {client.hasAccount && isOwner ? (
        <section className="flex flex-col gap-3">
          <h2 className="section-title">{t("resetPassword")}</h2>
          <p className="text-sm text-neutral-600">{t("resetPasswordHint")}</p>
          <form action={resetClientPasswordAction} className="flex max-w-md flex-col gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={client.id} />
            <Field label={t("newPassword")} name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
            <button type="submit" className="btn btn-primary self-start">
              {t("resetPassword")}
            </button>
          </form>
        </section>
      ) : null}
    </main>
  );
}
