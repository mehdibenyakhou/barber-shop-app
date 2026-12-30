"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { bookAsGuestAction, type GuestState } from "@/features/booking/guest-actions";

type Props = { booking: Record<"locale" | "serviceId" | "barber" | "startsAt" | "day", string> };

/** "Continue without an account": a name and a phone number are enough. */
export function GuestForm({ booking }: Props) {
  const t = useTranslations("Guest");
  const [state, action] = useActionState<GuestState, FormData>(bookAsGuestAction, {});
  return (
    <details className="card" data-testid="guest">
      <summary className="btn btn-secondary btn-lg w-full">{t("open")}</summary>
      <form action={action} className="mt-5 flex flex-col gap-4">
        {Object.entries(booking).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <Field label={t("name")} name="name" autoComplete="name" required maxLength={120} defaultValue={state.name} />
        <Field
          label={t("phone")}
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          required
          maxLength={30}
          hint={t("phoneHint")}
          defaultValue={state.phone}
        />
        {state.error ? (
          <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            {t(`errors.${state.error}`)}
          </p>
        ) : null}
        <SubmitButton pendingLabel={t("sending")} testId="confirm-guest">
          {t("submit")}
        </SubmitButton>
        <p className="text-sm text-neutral-500">{t("noStamps")}</p>
      </form>
    </details>
  );
}
