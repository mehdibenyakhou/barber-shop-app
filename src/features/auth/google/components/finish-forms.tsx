"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import type { FormState } from "../../actions";
import { FormField } from "../../components/form-field";
import { googleLinkAction, googleSignUpAction } from "../actions";

function ErrorText({ state }: { state: FormState }) {
  const t = useTranslations();
  if (!state.error) return null;
  return (
    <p role="alert" className="text-sm text-red-700">
      {state.error === "phone_taken" ? t("Google.phoneTaken") : t(`Auth.errors.${state.error}`)}
    </p>
  );
}

/** New client: the name comes from Google, the phone number does not. */
export function GoogleSignUpForm({ name }: { name: string }) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [state, action, pending] = useActionState<FormState, FormData>(googleSignUpAction, {});
  return (
    <form action={action} className="flex flex-col gap-4" data-testid="google-signup">
      <input type="hidden" name="locale" value={locale} />
      <FormField label={t("fullName")} name="fullName" autoComplete="name" required defaultValue={name} />
      <FormField label={t("phone")} name="phone" type="tel" autoComplete="tel" required dir="ltr" hint={t("phoneHint")} />
      <ErrorText state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-lg">
        {t("signUp")}
      </button>
    </form>
  );
}

/** Existing account: its password once, then Google is enough. */
export function GoogleLinkForm({ identifier }: { identifier: string }) {
  const t = useTranslations("Auth");
  const tGoogle = useTranslations("Google");
  const locale = useLocale();
  const [state, action, pending] = useActionState<FormState, FormData>(googleLinkAction, {});
  return (
    <form action={action} className="flex flex-col gap-4" data-testid="google-link">
      <input type="hidden" name="locale" value={locale} />
      <FormField label={t("identifier")} name="identifier" autoComplete="username" required dir="ltr" hint={t("identifierHint")} defaultValue={identifier} />
      <FormField label={t("password")} name="password" type="password" autoComplete="current-password" required />
      <ErrorText state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-lg">
        {tGoogle("link")}
      </button>
    </form>
  );
}
