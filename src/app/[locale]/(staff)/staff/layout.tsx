import { getTranslations } from "next-intl/server";
import { locale as rootLocale } from "next/root-params";
import { hasLocale } from "next-intl";
import { Suspense, type ReactNode } from "react";
import { Link, redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getCurrentProfile } from "@/lib/auth/session";

async function StaffOnly({ children }: { children: ReactNode }) {
  const profile = await getCurrentProfile();
  if (profile?.role !== "owner" && profile?.role !== "barber") {
    const requested = await rootLocale();
    const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
    redirect({ href: "/login", locale });
  }
  return children;
}

export default async function StaffLayout({ children }: LayoutProps<"/[locale]/staff">) {
  const t = await getTranslations("Staff");
  const tBooking = await getTranslations("Booking");
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4">
      <nav className="flex flex-wrap gap-4 border-b border-neutral-200 pb-3 text-sm">
        <Link href="/staff" className="font-semibold">
          {t("title")}
        </Link>
        <Link href="/staff/new">{t("newBooking")}</Link>
        <Link href="/staff/clients">{t("clients")}</Link>
      </nav>
      <Suspense fallback={<p className="text-sm text-neutral-500">{tBooking("loading")}</p>}>
        <StaffOnly>{children}</StaffOnly>
      </Suspense>
    </div>
  );
}
