"use client";

import type { ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";

/** Screens the shop works in: no visitor navigation or footer around schedules, forms and prices. */
const WORK_AREAS = ["/staff", "/owner"];

/** Shows its content on the visitor and client pages only. Reads the path: render inside <Suspense>. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return WORK_AREAS.some((area) => pathname === area || pathname.startsWith(`${area}/`)) ? null : children;
}
