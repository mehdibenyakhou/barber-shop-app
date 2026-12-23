"use client";

import { useFormStatus } from "react-dom";

type Props = { children: string; pendingLabel: string; className?: string; testId?: string };

/** Submit button that says it is working, and cannot be sent twice. */
export function SubmitButton({ children, pendingLabel, className = "btn btn-primary btn-lg", testId }: Props) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={className} data-testid={testId}>
      {pending ? pendingLabel : children}
    </button>
  );
}
