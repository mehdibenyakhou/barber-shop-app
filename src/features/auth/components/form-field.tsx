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

export function FormField({ label, name, type = "text", autoComplete, required, hint, dir, defaultValue }: FormFieldProps) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        dir={dir}
        defaultValue={defaultValue}
        className="min-h-11 rounded-md border border-neutral-300 px-3 py-2"
      />
      {hint ? <span className="text-xs text-neutral-500">{hint}</span> : null}
    </label>
  );
}
