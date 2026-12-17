import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/ui/action-form";
import { Field } from "@/components/ui/field";
import { createBarberAction, toggleBarberAction } from "@/features/staff/actions";
import { Link } from "@/i18n/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export default async function BarbersPage() {
  const t = await getTranslations("Owner.barbers");
  const locale = await getLocale();
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const supabase = await createClient();
  const { data: barbers } = await supabase
    .from("barbers")
    .select("id, display_name, active, profile_id")
    .eq("shop_id", profile.shopId)
    .order("sort_order")
    .order("created_at");

  return (
    <main className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <ul className="flex flex-col gap-2">
        {(barbers ?? []).map((barber) => (
          <li key={barber.id} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 p-3" data-testid="barber-row">
            <Link href={`/owner/barbers/${barber.id}`} className="link font-medium">
              {barber.display_name}
            </Link>
            <div className="flex items-center gap-3 text-sm">
              <span className="text-neutral-500">{barber.profile_id ? t("hasAccount") : t("noAccount")}</span>
              {!barber.active ? <span className="rounded bg-neutral-200 px-2 text-xs">{t("inactive")}</span> : null}
              <form action={toggleBarberAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="barberId" value={barber.id} />
                <input type="hidden" name="active" value={barber.active ? "false" : "true"} />
                <button type="submit" className="btn btn-secondary btn-sm">
                  {barber.active ? t("deactivate") : t("activate")}
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>

      <section className="rounded-lg border border-dashed border-neutral-300 p-4">
        <h2 className="mb-1 font-medium">{t("add")}</h2>
        <p className="mb-3 text-sm text-neutral-600">{t("addHint")}</p>
        <ActionForm action={createBarberAction} submitLabel={t("create")} resetOnSuccess>
          <input type="hidden" name="locale" value={locale} />
          <Field label={t("displayName")} name="displayName" required maxLength={60} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("phone")} name="phone" type="tel" dir="ltr" />
            <Field label={t("email")} name="email" type="email" dir="ltr" />
            <Field label={t("password")} name="password" type="password" autoComplete="new-password" hint={t("passwordHint")} />
          </div>
        </ActionForm>
      </section>
    </main>
  );
}
