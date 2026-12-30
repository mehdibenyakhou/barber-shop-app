"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  label: string;
  arrows: boolean;
  /** Key of the column to show first. */
  start?: string;
  children: ReactNode;
};

/** Size of what stays in place: the hours on the side, and the titles on top. */
const SIDE_REM = 3;
const TOP_REM = 3.5;

/** The moving part of a calendar: swipe it, or use the arrows. */
export function GridScroller({ label, arrows, start, children }: Props) {
  const t = useTranslations("Calendar");
  const box = useRef<HTMLDivElement>(null);
  const px = (rem: number) => rem * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const isRtl = (el: HTMLElement) => getComputedStyle(el).direction === "rtl";

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // The page can still be hidden behind its loading state here: wait until it has a size.
    const ready = new ResizeObserver(() => {
      if (el.clientWidth === 0) return;
      ready.disconnect();
      const view = el.getBoundingClientRect();
      const column = start ? el.querySelector<HTMLElement>(`[data-key="${CSS.escape(start)}"]`) : null;
      let left = 0;
      if (column) {
        const target = column.getBoundingClientRect();
        left = isRtl(el) ? target.right - view.right + px(SIDE_REM) : target.left - view.left - px(SIDE_REM);
      }
      // Down to the first thing to see: in that column, or in any of them.
      const tops = [...(column ?? el).querySelectorAll("[data-first]")].map((e) => e.getBoundingClientRect().top);
      const top = tops.length ? Math.min(...tops) - view.top - px(TOP_REM) : 0;
      // An exact position: a relative scroll of a pixel would snap to the next column.
      el.scrollTo({ left: el.scrollLeft + left, top: el.scrollTop + top, behavior: "instant" });
    });
    ready.observe(el);
    return () => ready.disconnect();
  }, [start]);

  const move = (direction: 1 | -1) => {
    const el = box.current;
    if (!el) return;
    el.scrollBy({ left: direction * (isRtl(el) ? -1 : 1) * (el.clientWidth - px(SIDE_REM)) });
  };

  return (
    <div className="flex flex-col gap-3">
      {arrows ? (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => move(-1)} aria-label={t("previous")} className="chip min-w-11">
            <span aria-hidden className="rtl:-scale-x-100">‹</span>
          </button>
          <button type="button" onClick={() => move(1)} aria-label={t("next")} className="chip min-w-11">
            <span aria-hidden className="rtl:-scale-x-100">›</span>
          </button>
        </div>
      ) : null}
      <div className="@container">
        <div
          ref={box}
          role="region"
          aria-label={label}
          tabIndex={0}
          className="max-h-[75svh] snap-x scroll-ps-12 overflow-auto overscroll-x-contain rounded-xl border border-line motion-safe:scroll-smooth"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
