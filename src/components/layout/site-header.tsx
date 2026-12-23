import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { HeaderFrame } from "@/components/layout/header-frame";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Logo } from "@/components/layout/logo";
import { NotificationsSlot } from "@/components/layout/notifications";
import { PublicOnly } from "@/components/layout/public-only";
import { SiteNav } from "@/components/layout/site-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { Link } from "@/i18n/navigation";

export async function SiteHeader() {
  const t = await getTranslations("Nav");
  return (
    <HeaderFrame>
      <Logo />
      {/* usePathname() is request data on dynamic routes: stream what depends on it. */}
      <Suspense fallback={null}>
        <PublicOnly>
          <SiteNav className="hidden gap-8 xl:flex" linkClassName="nav-link" />
        </PublicOnly>
      </Suspense>
      <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2">
        <div className="hidden xl:block">
          <Suspense fallback={null}>
            <LanguageSwitcher />
          </Suspense>
        </div>
        <Suspense fallback={null}>
          <NotificationsSlot />
        </Suspense>
        <Suspense fallback={<span className="size-11" />}>
          <UserMenu />
        </Suspense>
        <Suspense fallback={null}>
          <PublicOnly>
            <Link href="/book" className="btn btn-primary ms-2 hidden sm:inline-flex">
              {t("book")}
            </Link>
          </PublicOnly>
        </Suspense>
      </div>
    </HeaderFrame>
  );
}
