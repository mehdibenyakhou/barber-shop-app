import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { NavTabs, NavTabsFallback } from "@/components/layout/nav-tabs";
import { getCurrentProfile, requireStaff } from "@/lib/auth/session";

async function StaffOnly({ children }: { children: ReactNode }) {
  await requireStaff();
  return children;
}

type Tab = { href: string; label: string; ownerOnly?: boolean };

async function StaffTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const profile = await getCurrentProfile();
  return <NavTabs tabs={tabs.filter((tab) => !tab.ownerOnly || profile?.role === "owner")} label={label} />;
}

export default async function StaffLayout({ children }: LayoutProps<"/[locale]/staff">) {
  const t = await getTranslations("Staff");
  const tBooking = await getTranslations("Booking");
  const tabs: Tab[] = [
    { href: "/staff", label: t("title") },
    { href: "/staff/new", label: t("newBooking") },
    { href: "/staff/queue", label: t("queue"), ownerOnly: true },
    { href: "/staff/clients", label: t("clients") },
  ];
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8">
      <Suspense fallback={<NavTabsFallback tabs={tabs.filter((tab) => !tab.ownerOnly)} label={t("title")} />}>
        <StaffTabs tabs={tabs} label={t("title")} />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-neutral-500">{tBooking("loading")}</p>}>
        <StaffOnly>{children}</StaffOnly>
      </Suspense>
    </div>
  );
}
