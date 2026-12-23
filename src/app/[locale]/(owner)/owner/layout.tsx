import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { redirect } from "@/i18n/navigation";
import { NavTabs, NavTabsFallback } from "@/components/layout/nav-tabs";
import { getCurrentProfile } from "@/lib/auth/session";
import { routing } from "@/i18n/routing";
import { locale as rootLocale } from "next/root-params";
import { hasLocale } from "next-intl";

async function OwnerOnly({ children }: { children: ReactNode }) {
  const profile = await getCurrentProfile();
  if (profile?.role !== "owner") {
    const requested = await rootLocale();
    const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
    redirect({ href: "/login", locale });
  }
  return children;
}

export default async function OwnerLayout({ children }: LayoutProps<"/[locale]/owner">) {
  const t = await getTranslations("Owner");
  const tabs = [
    { href: "/owner", label: t("title") },
    { href: "/owner/services", label: t("services.title") },
    { href: "/owner/barbers", label: t("barbers.title") },
    { href: "/owner/products", label: t("products.title") },
    { href: "/owner/home", label: t("home.title") },
    { href: "/owner/photos", label: t("photos.title") },
    { href: "/owner/settings", label: t("settings.title") },
  ];
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-6 sm:px-8">
      <Suspense fallback={<NavTabsFallback tabs={tabs} label={t("title")} />}>
        <NavTabs tabs={tabs} label={t("title")} />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-neutral-500">{t("loading")}</p>}>
        <OwnerOnly>{children}</OwnerOnly>
      </Suspense>
    </div>
  );
}
