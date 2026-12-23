import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { HeaderMenu } from "@/components/layout/header-menu";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { SiteNav } from "@/components/layout/site-nav";
import { signOutAction } from "@/features/auth/actions";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

/** Site links and language, for the phone menu. */
async function SiteLinks() {
  const t = await getTranslations("Nav");
  return (
    <>
      <SiteNav className="flex flex-col gap-1" linkClassName="display py-1.5 text-3xl hover:text-gold-light" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/book" className="btn btn-primary">
          {t("book")}
        </Link>
        <Suspense fallback={<span />}>
          <LanguageSwitcher />
        </Suspense>
      </div>
    </>
  );
}

/** The account corner of the header. Reads the session (runtime data): render inside <Suspense>. */
export async function UserMenu() {
  const t = await getTranslations("Auth");
  const locale = await getLocale();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;

  if (!userId) {
    return (
      <>
        <Link href="/login" className="icon-btn" aria-label={t("signIn")} title={t("signIn")}>
          <PersonIcon />
        </Link>
        <HeaderMenu label={t("menu")} signedIn={false} site={<SiteLinks />} />
      </>
    );
  }

  const { data: profile } = await supabase.from("profiles").select("full_name, role, shops(loyalty_enabled)").eq("id", userId).single();
  const tNav = await getTranslations("Nav");
  const tOwner = await getTranslations("Owner");
  const tBookings = await getTranslations("MyBookings");
  const tStaff = await getTranslations("Staff");
  const tLoyalty = await getTranslations("Loyalty");
  const isClient = profile?.role === "client";
  const isStaff = profile?.role === "owner" || profile?.role === "barber";
  const item = "rounded-md px-3 py-2.5 text-start text-neutral-700 transition-colors hover:bg-neutral-200 hover:text-foreground -mx-3 xl:mx-0";

  return (
    <>
      <Link href={isStaff ? "/staff" : "/my-bookings"} className="icon-btn min-w-0" title={tNav("account")}>
        <PersonIcon />
        <span data-testid="user-name" dir="auto" className="max-w-16 truncate text-sm sm:max-w-40">
          {profile?.full_name}
        </span>
      </Link>
      <HeaderMenu
        label={t("menu")}
        signedIn
        site={<SiteLinks />}
        account={
          <>
            {isClient ? (
              <Link href="/my-bookings" className={item}>
                {tBookings("title")}
              </Link>
            ) : null}
            {isClient && profile.shops.loyalty_enabled ? (
              <Link href="/loyalty" className={item}>
                {tLoyalty("title")}
              </Link>
            ) : null}
            {isStaff ? (
              <Link href="/staff" className={item}>
                {tStaff("title")}
              </Link>
            ) : null}
            {profile?.role === "owner" ? (
              <Link href="/owner" className={item}>
                {tOwner("title")}
              </Link>
            ) : null}
            <form action={signOutAction} className="flex flex-col">
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className={`${item} cursor-pointer`}>
                {t("signOut")}
              </button>
            </form>
          </>
        }
      />
    </>
  );
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-current" strokeWidth={1.4} strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" />
    </svg>
  );
}
