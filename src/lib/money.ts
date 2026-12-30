/**
 * Money is always an integer number of minor units (centimes, millimes...) plus a
 * currency code. Never use floats for amounts: arithmetic stays in integers and
 * conversion to a decimal string happens only for display.
 */
import type { Locale } from "@/i18n/routing";

export type CurrencyCode = string; // ISO 4217, e.g. "DZD", "EUR", "MAD", "TND"

export type Money = { readonly amount: number; readonly currency: CurrencyCode };

/** Currencies offered in shop settings (others are still formatted correctly). */
export const SUPPORTED_CURRENCIES = ["DZD", "EUR", "USD", "MAD", "TND", "GBP", "CAD", "CHF"] as const;

/** Intl locale used for each interface language (region DZ: the shop is in Algeria). */
const INTL_LOCALE: Record<Locale, string> = { fr: "fr-DZ", ar: "ar-DZ", en: "en-US" };

export function intlLocale(locale: Locale): string {
  return INTL_LOCALE[locale];
}

function assertCurrency(currency: string): void {
  if (!/^[A-Z]{3}$/.test(currency)) throw new RangeError(`invalid currency: ${currency}`);
}

function assertMinorUnits(amount: number): void {
  if (!Number.isSafeInteger(amount)) throw new RangeError(`amount must be an integer number of minor units: ${amount}`);
}

/** Number of decimals of a currency: 2 for DZD/EUR, 3 for TND, 0 for JPY. */
export function minorUnitDigits(currency: CurrencyCode): number {
  assertCurrency(currency);
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function money(amount: number, currency: CurrencyCode): Money {
  assertMinorUnits(amount);
  assertCurrency(currency);
  return { amount, currency };
}

/** Exact decimal string of a minor-unit amount, e.g. 150050 DZD -> "1500.50". */
export function toDecimalString(amount: number, currency: CurrencyCode): string {
  assertMinorUnits(amount);
  const digits = minorUnitDigits(currency);
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount).toString().padStart(digits + 1, "0");
  if (digits === 0) return `${sign}${abs}`;
  return `${sign}${abs.slice(0, -digits)}.${abs.slice(-digits)}`;
}

/** Formats for display in the user's language, e.g. "1 500 DA" (fr) or "€15.50" (en): decimals only when there are some. */
export function formatMoney(value: Money, locale: Locale): string {
  const formatter = new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency: value.currency,
    trailingZeroDisplay: "stripIfInteger",
  });
  // A decimal string keeps the exact value (no binary floating point involved).
  return formatter.format(toDecimalString(value.amount, value.currency) as unknown as number);
}

/**
 * Parses what staff type in a price field ("1500", "1 500,50", "15.5") into minor units.
 * Returns null when the input is not a valid non-negative amount for this currency.
 */
export function parseMoneyInput(input: string, currency: CurrencyCode): number | null {
  const digits = minorUnitDigits(currency);
  const compact = input.trim().replace(/[\s  ]/g, "");
  const match = /^(\d+)(?:[.,](\d*))?$/.exec(compact);
  if (!match) return null;
  const whole = match[1] ?? "0";
  const fraction = match[2] ?? "";
  if (fraction.length > digits) return null;
  const minor = Number(`${whole}${fraction.padEnd(digits, "0")}`);
  return Number.isSafeInteger(minor) ? minor : null;
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) throw new Error(`currency mismatch: ${a.currency} vs ${b.currency}`);
}

export function addMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amount + b.amount, a.currency);
}

export function sumMoney(values: readonly Money[], currency: CurrencyCode): Money {
  return values.reduce((total, value) => addMoney(total, value), money(0, currency));
}

export function multiplyMoney(value: Money, quantity: number): Money {
  if (!Number.isSafeInteger(quantity)) throw new RangeError("quantity must be an integer");
  return money(value.amount * quantity, value.currency);
}
