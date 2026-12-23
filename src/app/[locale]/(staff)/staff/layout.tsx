import { getTranslations } from "next-intl/server";
import { locale as rootLocale } from "next/root-params";
import { hasLocale } from "next-intl";
import { Suspense, type ReactNode } from "react";
import { redirect } from "@/i18n/navigation";
import { NavTabs, NavTabsFallback } from "@/components/layout/nav-tabs";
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
  const tabs = [
    { href: "/staff", label: t("title") },
    { href: "/staff/new", label: t("newBooking") },
    { href: "/staff/queue", label: t("queue") },
    { href: "/staff/clients", label: t("clients") },
  ];
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8">
      <Suspense fallback={<NavTabsFallback tabs={tabs} label={t("title")} />}>
        <NavTabs tabs={tabs} label={t("title")} />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-neutral-500">{tBooking("loading")}</p>}>
        <StaffOnly>{children}</StaffOnly>
      </Suspense>
    </div>
  );
}
