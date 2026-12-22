"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Account links: in a row from the `sm` width up, behind one button on a phone. */
export function HeaderMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="shrink-0">
      <button
        ref={button}
        type="button"
        className="btn btn-ghost btn-sm sm:hidden"
        aria-expanded={open}
        aria-controls="header-menu"
        onClick={() => setOpen((o) => !o)}
        data-testid="header-menu-button"
      >
        {label}
      </button>
      <div
        id="header-menu"
        className={`${open ? "flex" : "hidden"} absolute inset-x-4 top-full flex-col gap-2 rounded-2xl border border-neutral-300 bg-surface p-3 sm:static sm:flex sm:flex-row sm:flex-wrap sm:border-0 sm:bg-transparent sm:p-0`}
        // Following a link keeps this header mounted: close the panel.
        onClick={(e) => {
          if ((e.target as Element).closest("a")) setOpen(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}
