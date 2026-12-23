import type { InputHTMLAttributes } from "react";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

export function Field({ label, hint, className, ...input }: FieldProps) {
  return (
    <label className={`flex flex-col gap-1 ${className ?? ""}`}>
      <span className="text-sm font-medium">{label}</span>
      <input {...input} className="min-h-11 rounded-md border border-neutral-300 px-3 py-2 placeholder:text-neutral-400" />
      {hint ? <span className="text-xs text-neutral-500">{hint}</span> : null}
    </label>
  );
}
