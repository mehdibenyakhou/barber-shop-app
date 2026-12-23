/**
 * Login identifiers: a user signs in with an email address OR a phone number.
 * Phone-only accounts get an internal auth address `<digits>@phone.invalid`
 * (`.invalid` is reserved by RFC 2606, so it can never be a real mailbox).
 */

export const PHONE_AUTH_DOMAIN = "phone.invalid";

/** Country calling code used for local numbers such as 0555 12 34 56 (Algeria). */
export const DEFAULT_COUNTRY_CODE = "213";

const E164 = /^\+[1-9][0-9]{7,14}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Identifier =
  | { kind: "email"; email: string }
  | { kind: "phone"; phone: string };

/** Normalizes a phone number to E.164 (+213555123456), or returns null if invalid. */
export function normalizePhone(input: string, countryCode = DEFAULT_COUNTRY_CODE): string | null {
  const trimmed = input.trim();
  if (!/^[+0-9\s().-]+$/.test(trimmed)) return null;

  let digits = trimmed.replace(/[\s().-]/g, "");
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;

  let candidate: string;
  if (digits.startsWith("+")) {
    candidate = digits;
  } else if (digits.startsWith("0")) {
    candidate = `+${countryCode}${digits.slice(1)}`;
  } else {
    return null;
  }

  return E164.test(candidate) ? candidate : null;
}

export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return EMAIL.test(email) ? email : null;
}

/** Reads what the user typed in the "email or phone" field. */
export function parseIdentifier(input: string): Identifier | null {
  if (input.includes("@")) {
    const email = normalizeEmail(input);
    return email ? { kind: "email", email } : null;
  }
  const phone = normalizePhone(input);
  return phone ? { kind: "phone", phone } : null;
}

/** Internal auth address for an account created with a phone number only. */
export function phoneAuthEmail(phone: string): string {
  if (!E164.test(phone)) throw new Error("phone must be E.164");
  return `${phone.slice(1)}@${PHONE_AUTH_DOMAIN}`;
}

export function isPhoneAuthEmail(email: string): boolean {
  return email.endsWith(`@${PHONE_AUTH_DOMAIN}`);
}

/** Keeps a phone number in its own order inside an Arabic sentence ("+213…", not "…213+"). */
export function ltr(phone: string): string {
  return `\u2066${phone}\u2069`;
}
