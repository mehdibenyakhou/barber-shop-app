"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  label: string;
  /** Signed out, a wide screen has nothing to put in this menu. */
  signedIn: boolean;
  /** Site navigation and language, already in the header bar on a wide screen. */
  site: ReactNode;
  /** Account links, for a signed-in user. */
  account?: ReactNode;
};

/** The header's menu: the whole screen on a phone, the account panel on a wide screen. */
export function HeaderMenu({ label, signedIn, site, account }: Props) {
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
    // Tabbing out of the panel closes it, so focus never lands behind it.
    const onFocus = (e: FocusEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open]);

  return (
    <div ref={root} className={`shrink-0 xl:relative ${signedIn ? "" : "xl:hidden"}`}>
      <button
        ref={button}
        type="button"
        className="icon-btn relative z-10"
        aria-label={label}
        aria-expanded={open}
        aria-controls="header-menu"
        onClick={() => setOpen((o) => !o)}
        data-testid="header-menu-button"
      >
        <span aria-hidden className="relative block h-3 w-6">
          <span className={`absolute inset-x-0 h-px bg-current transition-transform duration-300 ${open ? "top-1/2 rotate-45" : "top-0"}`} />
          <span className={`absolute inset-x-0 h-px bg-current transition-transform duration-300 ${open ? "top-1/2 -rotate-45" : "top-full"}`} />
        </span>
      </button>
      <div
        id="header-menu"
        className={`${open ? "flex" : "hidden"} fixed inset-x-0 top-(--header-h) bottom-0 flex-col gap-8 overflow-y-auto border-t border-line bg-background px-(--gutter) py-8 xl:absolute xl:inset-x-auto xl:end-0 xl:top-full xl:bottom-auto xl:mt-2 xl:w-64 xl:gap-0 xl:rounded-xl xl:border xl:bg-surface xl:p-3 xl:shadow-2xl`}
        // Following a link keeps this header mounted: close the panel.
        onClick={(e) => {
          if ((e.target as Element).closest("a")) setOpen(false);
        }}
      >
        <div className="flex flex-col gap-8 xl:hidden">{site}</div>
        {account ? <div className="flex flex-col gap-1 border-t border-line pt-6 xl:border-0 xl:pt-0">{account}</div> : null}
      </div>
    </div>
  );
}
