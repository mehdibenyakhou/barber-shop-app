"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, type ReactNode } from "react";

export type FormActionState = { ok?: boolean; error?: string };

type ActionFormProps<S extends FormActionState> = {
  action: (state: S, formData: FormData) => Promise<S>;
  submitLabel: string;
  children: ReactNode;
  className?: string;
  /** Clear the fields after a successful submit (forms that add a new item). */
  resetOnSuccess?: boolean;
};

/** Form bound to a server action, showing the translated error or a saved message. */
export function ActionForm<S extends FormActionState>({
  action,
  submitLabel,
  children,
  className,
  resetOnSuccess,
}: ActionFormProps<S>) {
  const t = useTranslations("Owner");
  const [state, formAction, pending] = useActionState<S, FormData>(action, {} as Awaited<S>);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (resetOnSuccess && state.ok) formRef.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form ref={formRef} action={formAction} className={className ?? "flex flex-col gap-3"}>
      {children}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-md bg-gold hover:bg-gold-light px-4 py-2 text-sm text-ink disabled:opacity-60">
          {submitLabel}
        </button>
        {state.error ? (
          <span role="status" className="text-sm text-red-700">
            {t(`errors.${state.error}` as "errors.unexpected")}
          </span>
        ) : state.ok ? (
          <span role="status" className="text-sm text-green-700">
            {t("saved")}
          </span>
        ) : null}
      </div>
    </form>
  );
}
