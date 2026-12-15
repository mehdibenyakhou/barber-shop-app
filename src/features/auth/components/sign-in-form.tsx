"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Link } from "@/i18n/navigation";
import { signInAction, type FormState } from "../actions";
import { FormField } from "./form-field";

export function SignInForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const next = useSearchParams().get("next") ?? "";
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
      ) : null}
      <button type="submit" disabled={pending} className="rounded-full bg-gold hover:bg-gold-light px-6 py-3 text-ink disabled:opacity-60">
        {t("signIn")}
      </button>
      <p className="text-sm">
        {t("noAccount")}{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="underline">
          {t("signUp")}
        </Link>
      </p>
    </form>
  );
}
