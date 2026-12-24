"use client";

import type { ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";

/** Screens the shop works in: no visitor navigation or footer around schedules, forms and prices. */
const WORK_AREAS = ["/staff", "/owner"];

/** Screens where the visitor fills something in: a long footer would outweigh the form. */
const FORM_PAGES = ["/login", "/signup", "/google", "/book"];

const isUnder = (pathname: string, areas: string[]) => areas.some((area) => pathname === area || pathname.startsWith(`${area}/`));

/** Shows its content on the visitor and client pages only. Reads the path: render inside <Suspense>. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return isUnder(pathname, WORK_AREAS) ? null : children;
}

/** Picks between two versions of a block. Reads the path: render inside <Suspense>. */
export function FormPages({ forms, others }: { forms: ReactNode; others: ReactNode }) {
  return isUnder(usePathname(), FORM_PAGES) ? forms : others;
}
