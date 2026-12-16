"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { markReadAction } from "@/features/notifications/actions";
import { notificationHref, notificationText, type AppNotification } from "@/features/notifications/format";
import { Link } from "@/i18n/navigation";
import { browserClient } from "@/lib/supabase/browser";

type Props = { userId: string; locale: string; timeZone: string; initial: AppNotification[] };

/** Bell with the unread count; new notifications arrive live (Supabase Realtime). */
export function NotificationBell({ userId, locale, timeZone, initial }: Props) {
  const t = useTranslations("Notifications");
  const [items, setItems] = useState(initial);
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = browserClient();
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let stopped = false;
    // Realtime checks row-level security with the user's token: hand it over before joining.
    void supabase.auth.getSession().then(async ({ data }) => {
      if (stopped || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`notifications-${userId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` },
          (msg) => {
            const added = msg.new as AppNotification;
            setItems((list) => [added, ...list.filter((n) => n.id !== added.id)].slice(0, 30));
          },
        )
        .subscribe();
    });
    return () => {
      stopped = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userId]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const unread = items.filter((n) => !n.read_at).length;
  const markAll = () => {
    const now = new Date().toISOString();
    setItems((list) => list.map((n) => ({ ...n, read_at: n.read_at ?? now })));
    startTransition(() => markReadAction());
  };

  return (
    <div className="relative" ref={panel}>
      <button
        type="button"
        className="btn btn-ghost btn-sm relative"
        aria-label={t("open", { count: unread })}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        data-testid="notification-bell"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth={1.8}>
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 ? (
          <span className="absolute -end-1 -top-1 min-w-5 rounded-full bg-gold px-1 text-center text-xs font-bold text-black" data-testid="notification-count">
            {unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="choice-card fixed inset-x-2 top-16 z-30 flex flex-col gap-2 bg-neutral-950/95 p-3 text-sm shadow-2xl backdrop-blur sm:absolute sm:inset-x-auto sm:start-0 sm:top-auto sm:mt-2 sm:w-80" role="dialog" aria-label={t("title")}>
          <div className="flex items-center justify-between">
            <span className="font-semibold">{t("title")}</span>
            {unread > 0 ? (
              <button type="button" className="link text-xs" onClick={markAll}>
                {t("markAll")}
              </button>
            ) : null}
          </div>
          {items.length === 0 ? <p className="text-neutral-500">{t("empty")}</p> : null}
          <ul className="flex max-h-96 flex-col gap-1 overflow-y-auto">
            {items.map((n) => {
              const text = notificationText(n, locale, timeZone);
              return (
                <li key={n.id} data-testid="notification">
                  <Link
                    href={notificationHref(n.kind)}
                    onClick={() => {
                      setOpen(false);
                      if (!n.read_at) startTransition(() => markReadAction(n.id));
                    }}
                    className={`block rounded-md p-2 hover:bg-white/5 ${n.read_at ? "text-neutral-500" : ""}`}
                  >
                    {!n.read_at ? <span className="me-1 inline-block size-2 rounded-full bg-gold" aria-hidden="true" /> : null}
                    {t(text.key, text.values)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
