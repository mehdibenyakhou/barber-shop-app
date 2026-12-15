"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { signUpAction, type FormState } from "../actions";
import { FormField } from "./form-field";

export function SignUpForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const next = useSearchParams().get("next") ?? "";
  const [state, action, pending] = useActionState<FormState, FormData>(signUpAction, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <FormField label={t("fullName")} name="fullName" autoComplete="name" required />
      <FormField label={t("phone")} name="phone" type="tel" autoComplete="tel" required dir="ltr" hint={t("phoneHint")} />
      <FormField label={t("emailOptional")} name="email" type="email" autoComplete="email" dir="ltr" />
      <FormField label={t("password")} name="password" type="password" autoComplete="new-password" required hint={t("passwordHint")} />
      {state.error ? (
        <p role="alert" className="text-sm text-red-700">
          {t(`errors.${state.error}`)}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="rounded-full bg-gold hover:bg-gold-light px-6 py-3 text-ink disabled:opacity-60">
        {t("signUp")}
      </button>
    </form>
  );
}
