import { getLocale, getTranslations } from "next-intl/server";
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
      <Link href="/login" className="text-sm underline">
        {t("signIn")}
      </Link>
    );
  }

  const { data: profile } = await supabase.from("profiles").select("full_name, role").eq("id", userId).single();
  const tOwner = await getTranslations("Owner");
  const tBookings = await getTranslations("MyBookings");
  const tStaff = await getTranslations("Staff");

  return (
    <form action={signOutAction} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <input type="hidden" name="locale" value={locale} />
      <span data-testid="user-name">{profile?.full_name}</span>
      {profile?.role === "client" ? (
        <Link href="/my-bookings" className="underline">
          {tBookings("title")}
        </Link>
      ) : null}
      {profile?.role === "owner" || profile?.role === "barber" ? (
        <Link href="/staff" className="underline">
          {tStaff("title")}
        </Link>
      ) : null}
      {profile?.role === "owner" ? (
        <Link href="/owner" className="underline">
          {tOwner("title")}
        </Link>
      ) : null}
      <button type="submit" className="underline">
        {t("signOut")}
      </button>
    </form>
  );
}
