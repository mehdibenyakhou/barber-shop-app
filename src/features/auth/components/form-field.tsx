"use client";

import { useId } from "react";
import { PasswordInput } from "./password-input";

type FormFieldProps = {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  required?: boolean;
  hint?: string;
  dir?: "ltr" | "rtl" | "auto";
  defaultValue?: string;
};

/** Field of the sign-in pages. Same height and curve as the large buttons under it. */
export function FormField({ label, type = "text", hint, dir, ...rest }: FormFieldProps) {
  const id = useId();
  const input = { ...rest, id, "aria-describedby": hint ? `${id}-hint` : undefined };
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="self-start text-sm font-medium">
        {label}
      </label>
      {type === "password" ? <PasswordInput {...input} /> : <input {...input} type={type} dir={dir} className="auth-input" />}
      {hint ? (
        <span id={`${id}-hint`} className="text-xs text-neutral-500">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
