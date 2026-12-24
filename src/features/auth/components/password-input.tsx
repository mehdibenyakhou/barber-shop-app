"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { flushSync } from "react-dom";

type Props = Omit<ComponentProps<"input">, "type" | "dir" | "className" | "ref">;

/** Password field with a small face: it opens its eyes while the password can be read. */
export function PasswordInput(props: Props) {
  const t = useTranslations("Auth");
  const ref = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);

  // Hidden again before it is sent: browsers may remember what is typed in plain text fields.
  useEffect(() => {
    const form = ref.current?.form;
    const hide = () => setVisible(false);
    form?.addEventListener("submit", hide);
    return () => form?.removeEventListener("submit", hide);
  }, []);

  function toggle() {
    const input = ref.current;
    const caret = input && document.activeElement === input ? ([input.selectionStart, input.selectionEnd] as const) : null;
    flushSync(() => setVisible((v) => !v));
    // Changing the type moves the caret to the start in some browsers.
    if (caret) input?.setSelectionRange(...caret);
  }

  return (
    // Left to right in Arabic too, or "abc!" would read "!abc" once shown.
    <div dir="ltr" className="relative">
      <input
        {...props}
        ref={ref}
        type={visible ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="auth-input pe-16"
      />
      <button
        type="button"
        aria-pressed={visible}
        aria-controls={props.id}
        onMouseDown={(e) => e.preventDefault()} // keeps the phone keyboard open
        onClick={toggle}
        className="peek"
      >
        <span className="sr-only">{t("showPassword")}</span>
        <PeekFace />
      </button>
    </div>
  );
}

/** Drawn, not an emoji character: phones draw those differently and cannot animate them. */
function PeekFace() {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className="peek-face">
      <circle cx="16" cy="16" r="14" fill="var(--color-gold)" />
      <g fill="none" stroke="var(--color-ink)" strokeWidth="1.8" strokeLinecap="round">
        <path className="peek-brow" d="M8.4 8.6q2.4-1.7 4.6-.5M19 8.1q2.2-1.2 4.6.5" />
        <path className="peek-lash" d="M7.8 14.4q3 2.6 6 0M18.2 14.4q3 2.6 6 0" />
        <path d="M11.5 21.8q4.5 3.4 9 0" />
      </g>
      <g className="peek-eyes">
        <ellipse cx="10.8" cy="14.2" rx="3.3" ry="3.9" fill="#fff" />
        <ellipse cx="21.2" cy="14.2" rx="3.3" ry="3.9" fill="#fff" />
        <g className="peek-pupils" fill="var(--color-ink)">
          <circle cx="10.8" cy="14.4" r="1.8" />
          <circle cx="21.2" cy="14.4" r="1.8" />
        </g>
      </g>
    </svg>
  );
}
