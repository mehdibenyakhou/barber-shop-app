"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { resetPhotoAction, savePhotoAction, type PhotoResult } from "../photo-actions";
import type { PhotoSlot } from "../photo-slots";
import { resizePhoto } from "../resize-photo";

type Props = {
  slot: PhotoSlot;
  label: string;
  /** The owner's picture is in place, so it can be taken back. */
  own: boolean;
  /** A barber without a picture goes back to an initial, not to a built-in picture. */
  resetLabel: string;
  children: ReactNode;
};

/** One picture of the site, with its buttons to change it or take it back. */
export function PhotoEditor({ slot, label, own, resetLabel, children }: Props) {
  const t = useTranslations("Owner.photos");
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<PhotoResult | null>(null);

  const run = (work: () => Promise<PhotoResult>) => {
    setResult(null);
    start(async () => {
      let next: PhotoResult;
      try {
        next = await work();
      } catch {
        next = { ok: false, error: "unexpected" }; // no connection, for example
      }
      setResult(next);
    });
  };

  const send = (file: File) =>
    run(async () => {
      const formData = new FormData();
      formData.set("slot", slot);
      try {
        formData.set("file", await resizePhoto(file), "photo.jpg");
      } catch {
        return { ok: false, error: "badFile" };
      }
      return savePhotoAction(formData);
    });

  return (
    <div role="group" aria-label={label} aria-busy={pending} className="flex min-w-0 flex-col gap-3" data-testid={`photo-${slot}`}>
      <div className={`transition-opacity ${pending ? "opacity-40" : ""}`}>{children}</div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="font-medium wrap-anywhere" dir="auto">
          {label}
        </p>
        <p className="text-sm text-neutral-600">{own ? t("own") : t("builtIn")}</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label={t("choose", { name: label })}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // the same file can be chosen again
          if (file) send(file);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => input.current?.click()} className="btn btn-secondary btn-sm">
          {pending ? t("working") : t("change")}
        </button>
        {own ? (
          <button type="button" disabled={pending} onClick={() => run(() => resetPhotoAction(slot))} className="btn btn-ghost btn-sm">
            {resetLabel}
          </button>
        ) : null}
      </div>
      <p role="status" className={`min-h-5 text-sm ${result?.ok ? "text-green-700" : "text-red-700"}`}>
        {result ? (result.ok ? t("saved") : t(`errors.${result.error}`)) : null}
      </p>
    </div>
  );
}
