"use client";

import { useEffect, useRef } from "react";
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
  const nav = useRef<HTMLElement>(null);
  const current = tabs.findIndex((tab, i) => isActive(tab.href, i));
  // On a phone the tabs are one sideways-scrolling row: keep the current one in sight.
  useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);

  return (
    <nav ref={nav} aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
      {tabs.map((tab, i) => {
        const active = isActive(tab.href, i);
        return (
          <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined} className={`chip shrink-0 ${active ? "chip-active" : ""}`}>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
