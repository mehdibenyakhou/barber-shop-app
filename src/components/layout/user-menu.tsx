import { getLocale, getTranslations } from "next-intl/server";
import { HeaderMenu } from "@/components/layout/header-menu";
import { signOutAction } from "@/features/auth/actions";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

/** Reads the session (runtime data): render inside <Suspense>. */
export async function UserMenu() {
  const t = await getTranslations("Auth");
  const locale = await getLocale();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;

  if (!userId) {
    return (
      <Link href="/login" className="btn btn-primary btn-sm">
        {t("signIn")}
      </Link>
    );
  }

  const { data: profile } = await supabase.from("profiles").select("full_name, role, shops(loyalty_enabled)").eq("id", userId).single();
  const tOwner = await getTranslations("Owner");
  const tBookings = await getTranslations("MyBookings");
  const tStaff = await getTranslations("Staff");
  const tLoyalty = await getTranslations("Loyalty");

  return (
    <>
      <span data-testid="user-name" dir="auto" className="min-w-0 truncate px-1 text-sm font-medium text-gold-light">
        {profile?.full_name}
      </span>
      <HeaderMenu label={t("menu")}>
        {profile?.role === "client" ? (
          <Link href="/my-bookings" className="btn btn-secondary btn-sm">
            {tBookings("title")}
          </Link>
        ) : null}
        {profile?.role === "client" && profile.shops.loyalty_enabled ? (
          <Link href="/loyalty" className="btn btn-secondary btn-sm">
            {tLoyalty("title")}
          </Link>
        ) : null}
        {profile?.role === "owner" || profile?.role === "barber" ? (
          <Link href="/staff" className="btn btn-secondary btn-sm">
            {tStaff("title")}
          </Link>
        ) : null}
        {profile?.role === "owner" ? (
          <Link href="/owner" className="btn btn-secondary btn-sm">
            {tOwner("title")}
          </Link>
        ) : null}
        <form action={signOutAction} className="flex flex-col">
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className="btn btn-ghost btn-sm">
            {t("signOut")}
          </button>
        </form>
      </HeaderMenu>
    </>
  );
}
