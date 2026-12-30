import type { Locale } from "@/i18n/routing";
import { toDecimalString } from "@/lib/money";

export const EXPORTS = ["sales", "days", "barbers", "services", "products"] as const;
export type ExportName = (typeof EXPORTS)[number];

export type Cell = string | number | { amount: number };

/**
 * A CSV file that Excel opens with a double click: French and Arabic versions expect ";" between
 * cells and a decimal comma. The first character (BOM) tells Excel the text is UTF-8.
 */
export function toCsv(rows: Cell[][], locale: Locale, currency: string): string {
  const separator = locale === "en" ? "," : ";";
  const text = (cell: Cell) => {
    if (typeof cell === "number") return String(cell);
    if (typeof cell === "object") {
      const decimal = toDecimalString(cell.amount, currency);
      return locale === "en" ? decimal : decimal.replace(".", ",");
    }
    // Clients type their own name when booking: never let a spreadsheet run it as a formula.
    const safe = /^\s*[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
    return /[",;\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  return `\uFEFF${rows.map((row) => row.map(text).join(separator)).join("\r\n")}\r\n`;
}
