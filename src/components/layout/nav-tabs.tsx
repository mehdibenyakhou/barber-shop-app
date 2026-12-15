"use client";

import { Link, usePathname } from "@/i18n/navigation";

type Tab = { href: string; label: string };

/** Section tabs (staff, owner) as pills; the current one is gold. */
export function NavTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const pathname = usePathname();
  // The first tab is the section root: it only matches itself, not its sub-pages.
  const isActive = (href: string, i: number) => (i === 0 ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  return <TabList tabs={tabs} label={label} isActive={isActive} />;
}

/** Same pills with nothing selected, while the path is not known yet. */
export function NavTabsFallback({ tabs, label }: { tabs: Tab[]; label: string }) {
  return <TabList tabs={tabs} label={label} isActive={() => false} />;
}

function TabList({ tabs, label, isActive }: { tabs: Tab[]; label: string; isActive: (href: string, i: number) => boolean }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {tabs.map((tab, i) => {
        const active = isActive(tab.href, i);
        return (
          <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined} className={`chip ${active ? "chip-active" : ""}`}>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
