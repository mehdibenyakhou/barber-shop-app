"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/** Shown instead of a page that failed, in the visitor's language. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("Error");
  const tNotFound = useTranslations("NotFound");
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 py-24 text-center">
      <h1 className="page-title">{t("title")}</h1>
      <p className="text-neutral-600">{t("text")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => retry()} className="btn btn-primary">
          {t("retry")}
        </button>
        <Link href="/" className="btn btn-secondary">
          {tNotFound("backHome")}
        </Link>
      </div>
    </main>
  );
}
