"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { ltr } from "@/lib/auth/identifier";
import { confirmSmsAction, recaptchaKeyAction, sendSmsAction } from "../actions";
import { recaptchaToken } from "../recaptcha";
import type { PhoneError } from "../service";

/** "Get a code by SMS", then the field to type it. Confirming refreshes the page around it. */
export function SmsForm({ phone }: { phone: string }) {
  const t = useTranslations("Phone");
  const locale = useLocale();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<PhoneError>();
  const [sending, startSending] = useTransition();
  const [checking, startChecking] = useTransition();
  const robotCheck = useRef<HTMLDivElement>(null);

  const send = () =>
    startSending(async () => {
      setError(undefined);
      try {
        const siteKey = await recaptchaKeyAction();
        if (!siteKey) return setError("send_failed");
        const result = await sendSmsAction(locale, await recaptchaToken(robotCheck.current!, siteKey, locale));
        setError(result.error);
        if (!result.error) setSent(true);
      } catch {
        setError("send_failed");
      }
    });

  const confirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code"));
    startChecking(async () => {
      try {
        setError((await confirmSmsAction(locale, code)).error);
      } catch {
        setError("unexpected");
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {sent ? (
        <form onSubmit={confirm} className="flex flex-col gap-3">
          <p role="status">{t("codeSent", { phone: ltr(phone) })}</p>
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t("code")}</span>
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={12}
              dir="ltr"
              className="max-w-40 rounded-md border border-neutral-300 px-3 py-2 text-lg tracking-widest"
            />
          </label>
          <button type="submit" disabled={checking || sending} className="btn btn-primary self-start">
            {t("confirm")}
          </button>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className="text-red-700">
          {t(`errors.${error}`)}
        </p>
      ) : null}
      <button type="button" onClick={send} disabled={sending || checking} className={sent ? "link self-start" : "btn btn-secondary self-start"}>
        {sending ? t("sending") : sent ? t("resend") : t("sendSms")}
      </button>
      <p className="text-xs text-neutral-500">{t("recaptcha")}</p>
      <div ref={robotCheck} />
    </div>
  );
}
