import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { Link, redirect } from "@/i18n/navigation";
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
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4">
      <nav className="flex flex-wrap gap-4 border-b border-neutral-200 pb-3 text-sm">
        <Link href="/owner" className="font-semibold">
          {t("title")}
        </Link>
        <Link href="/owner/services">{t("services.title")}</Link>
        <Link href="/owner/barbers">{t("barbers.title")}</Link>
        <Link href="/owner/home">{t("home.title")}</Link>
      </nav>
      <Suspense fallback={<p className="text-sm text-neutral-500">{t("loading")}</p>}>
        <OwnerOnly>{children}</OwnerOnly>
      </Suspense>
    </div>
  );
}
