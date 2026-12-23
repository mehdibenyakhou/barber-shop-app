"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import type { FormState } from "../../actions";
import { FormField } from "../../components/form-field";
import { googleLinkAction, googlePasswordAction } from "../actions";

function PasswordForm(props: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  testId: string;
  label: string;
  hint?: string;
  autoComplete: string;
  submit: string;
}) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [state, action, pending] = useActionState<FormState, FormData>(props.action, {});
  return (
    <form action={action} className="flex flex-col gap-4" data-testid={props.testId}>
      <input type="hidden" name="locale" value={locale} />
      <FormField label={props.label} name="password" type="password" autoComplete={props.autoComplete} required hint={props.hint} />
      {state.error ? (
        <p role="alert" className="text-sm text-red-700">
          {t(`errors.${state.error}`)}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn btn-primary btn-lg">
        {props.submit}
      </button>
    </form>
  );
}

/** Existing account on an address Google does not run: its password once, then Google is enough. */
export function GoogleLinkForm() {
  const t = useTranslations();
  return (
    <PasswordForm
      action={googleLinkAction}
      testId="google-link"
      label={t("Auth.password")}
      autoComplete="current-password"
      submit={t("Google.link")}
    />
  );
}

/** Google replaced the old password: the person may choose a new one. */
export function GooglePasswordForm() {
  const t = useTranslations();
  return (
    <PasswordForm
      action={googlePasswordAction}
      testId="google-password"
      label={t("Google.newPassword")}
      hint={t("Auth.passwordHint")}
      autoComplete="new-password"
      submit={t("Google.savePassword")}
    />
  );
}
