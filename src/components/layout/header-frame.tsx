"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Sticky header: clear over the photograph at the top of a page, solid once the page moves. */
export function HeaderFrame({ children }: { children: ReactNode }) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setMoved(!entry!.isIntersecting));
    observer.observe(sentinel.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div ref={sentinel} aria-hidden className="absolute top-0 h-4 w-px" />
      <header className="sticky top-0 z-40 h-(--header-h)">
        {/* Its own layer: a filter on the header itself would trap the full-screen menu inside it. */}
        <div
          aria-hidden
          className={`absolute inset-0 border-b bg-background/90 backdrop-blur-md transition-opacity duration-300 ${moved ? "border-line opacity-100" : "border-transparent opacity-0"}`}
        />
        <div className="wrap relative flex h-full items-center justify-between gap-4">{children}</div>
      </header>
    </>
  );
}
