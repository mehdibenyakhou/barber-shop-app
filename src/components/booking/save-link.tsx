"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

/** Saves the private link: the phone's share sheet (WhatsApp, notes...) or, without one, a copy. */
export function SaveLink() {
  const t = useTranslations("Guest");
  const [copied, setCopied] = useState(false);
  const save = async () => {
    const url = `${window.location.origin}${window.location.pathname}`;
    try {
      if (navigator.share) return await navigator.share({ title: t("title"), url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Closed without sharing, or no permission: the address bar still has the link.
    }
  };
  return (
    <button type="button" onClick={save} className="btn btn-primary">
      <span aria-live="polite">{copied ? t("copied") : t("save")}</span>
    </button>
  );
}
