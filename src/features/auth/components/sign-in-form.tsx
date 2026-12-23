"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Link } from "@/i18n/navigation";
import { signInAction, type FormState } from "../actions";
import { FormField } from "./form-field";

const GOOGLE_ERRORS = ["google_cancelled", "google_expired", "google_failed"] as const;

export function SignInForm() {
  const t = useTranslations("Auth");
  const tGoogle = useTranslations("Google");
  const locale = useLocale();
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const googleError = GOOGLE_ERRORS.find((e) => e === params.get("error"));
  const [state, action, pending] = useActionState<FormState, FormData>(signInAction, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <FormField label={t("identifier")} name="identifier" autoComplete="username" required dir="ltr" hint={t("identifierHint")} />
      <FormField label={t("password")} name="password" type="password" autoComplete="current-password" required />
      {state.error ? (
        <p role="alert" className="text-sm text-red-700">
          {t(`errors.${state.error}`)}
        </p>
      ) : googleError ? (
        <p role="alert" className="text-sm text-red-700">
          {tGoogle(`errors.${googleError}`)}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn btn-primary btn-lg">
        {t("signIn")}
      </button>
      <p className="text-sm">
        {t("noAccount")}{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="link">
          {t("signUp")}
        </Link>
      </p>
    </form>
  );
}
