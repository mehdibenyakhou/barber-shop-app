"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { signInAction, type FormState } from "../actions";
import { FormField } from "./form-field";

export function SignInForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [state, action, pending] = useActionState<FormState, FormData>(signInAction, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <FormField label={t("identifier")} name="identifier" autoComplete="username" required dir="ltr" hint={t("identifierHint")} />
      <FormField label={t("password")} name="password" type="password" autoComplete="current-password" required />
      {state.error ? (
        <p role="alert" className="text-sm text-red-700">
          {t(`errors.${state.error}`)}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="rounded-full bg-neutral-900 px-6 py-3 text-white disabled:opacity-60">
        {t("signIn")}
      </button>
    </form>
  );
}
