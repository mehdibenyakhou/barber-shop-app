import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { loadHomeData } from "@/features/home/content";
import { Link } from "@/i18n/navigation";

/** The shop's name as a signature, with an open razor for its mark. */
export function Logo() {
  return (
    <Link href="/" className="flex min-w-0 items-center gap-3" data-testid="logo">
      <RazorMark className="h-7 w-auto shrink-0 text-gold" />
      <span className="display truncate text-xl leading-tight sm:text-2xl">
        <Suspense fallback={null}>
          <ShopName />
        </Suspense>
      </span>
    </Link>
  );
}

/** The name set by the owner. Read from the database: render inside <Suspense>. */
export async function ShopName() {
  const t = await getTranslations("Metadata");
  return (await loadHomeData()).shopName ?? t("title");
}

function RazorMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 34 28" className={className} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden>
      {/* Handle, pivot, then the blade standing open. */}
      <path d="M2 25.5c6-1.2 11-3.7 15.2-7.6l1.7 1.9C14.5 24 9 26.6 2.6 27.3Z" />
      <circle cx="18.6" cy="18.3" r="1.1" fill="currentColor" />
      <path d="M17.2 16.4 28.5 1l3.8 3.9c-1.5 5.4-5.6 9.8-11.8 13.2Z" />
      <path d="m21 14.7 8.8-10.1" strokeWidth="0.9" />
    </svg>
  );
}
