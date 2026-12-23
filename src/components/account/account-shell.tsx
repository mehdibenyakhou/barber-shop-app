import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { NavTabs, NavTabsFallback } from "@/components/layout/nav-tabs";

/** Frame of the client's account: its tabs, then the page. */
export async function AccountShell({ children }: { children: ReactNode }) {
  const [t, tLoyalty] = await Promise.all([getTranslations("MyBookings"), getTranslations("Loyalty")]);
  const tabs = [
    { href: "/my-bookings", label: t("title") },
    { href: "/loyalty", label: tLoyalty("title") },
  ];
  return (
    <main className="wrap flex max-w-7xl flex-1 flex-col gap-10 py-8 lg:py-14">
      <Suspense fallback={<NavTabsFallback tabs={tabs} label={t("tabs")} />}>
        <NavTabs tabs={tabs} label={t("tabs")} />
      </Suspense>
      {children}
    </main>
  );
}
