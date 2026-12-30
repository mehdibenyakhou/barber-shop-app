import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountShell } from "@/components/account/account-shell";
import { AddToHomeScreen } from "@/components/install/add-to-home-screen";
import { StampCard } from "@/components/loyalty/stamp-card";
import { PhoneNotice } from "@/features/phone/components/phone-notice";
import { phoneToConfirm } from "@/features/phone/queries";
import { loadOwnCard } from "@/features/loyalty/queries";
import { appleWalletConfig, googleWalletConfig } from "@/features/wallet/config";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentProfile } from "@/lib/auth/session";

async function Card({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const t = await getTranslations("Loyalty");
  const locale = (await getLocale()) as Locale;
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/loyalty`)}`);

  const unconfirmed = await phoneToConfirm(profile.id);
  if (unconfirmed) return <PhoneNotice phone={unconfirmed} />;

  const card = await loadOwnCard(profile.id);
  if (!card?.rules.enabled) return <p className="text-sm text-neutral-600">{t("off")}</p>;

  const { progress } = card;
  const google = googleWalletConfig() !== null;
  const apple = appleWalletConfig() !== null;
  return (
    <div className="flex flex-col gap-6">
      {error === "wallet" ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {t("walletError")}
        </p>
      ) : null}
      <StampCard
        shopName={card.shop.name}
        clientName={card.clientName}
        reward={card.rules.reward[locale] ?? t("defaultReward")}
        progress={progress}
        label={t("cardLabel", { stamps: progress.stamps, required: progress.required })}
      />
      <p className="text-center text-sm" role="status" data-testid="loyalty-status">
        {progress.full ? t("full") : t("missing", { count: progress.missing })}
        {progress.extra > 0 ? ` ${t("extra", { count: progress.extra })}` : ""}
      </p>
      <Link href="/book" className="btn btn-primary self-center">
        {t("book")}
      </Link>
      <AddToHomeScreen shopName={card.shop.name} />
      {google || apple ? (
        <div className="flex flex-col items-center gap-3">
          {/* Plain links: these addresses are not pages, so nothing may prefetch them. */}
          {google ? (
            <a href={`/api/wallet/google?lang=${locale}`} className="btn btn-secondary w-full max-w-xs">
              {t("addGoogle")}
            </a>
          ) : null}
          {apple ? (
            <>
              <a href={`/api/wallet/apple?lang=${locale}`} className="btn btn-secondary w-full max-w-xs">
                {t("addApple")}
              </a>
              <p className="text-center text-xs text-neutral-500">{t("appleHint")}</p>
            </>
          ) : null}
        </div>
      ) : null}
      <p className="text-center text-xs text-neutral-500">{t("how")}</p>
    </div>
  );
}

export default async function LoyaltyPage({ searchParams }: PageProps<"/[locale]/loyalty">) {
  const t = await getTranslations("Loyalty");
  const tBooking = await getTranslations("Booking");
  return (
    <AccountShell>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-8">
        <h1 className="page-title">{t("title")}</h1>
      <Suspense fallback={<div role="status" aria-label={tBooking("loading")} className="skeleton h-80" />}>
        <Card searchParams={searchParams as Promise<{ error?: string }>} />
      </Suspense>
      </div>
    </AccountShell>
  );
}
