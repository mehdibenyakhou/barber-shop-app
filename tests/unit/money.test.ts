import { describe, expect, it } from "vitest";
import {
  addMoney,
  formatMoney,
  minorUnitDigits,
  money,
  multiplyMoney,
  parseMoneyInput,
  sumMoney,
  toDecimalString,
} from "@/lib/money";

// Intl inserts narrow no-break spaces and direction marks; compare on normalized text.
const plain = (s: string) => s.replace(/[  ]/g, " ").replace(/[‎‏؜]/g, "");

describe("formatMoney", () => {
  it("1500 centimes EUR: '15 €' in French and '€15' in English", () => {
    expect(plain(formatMoney(money(1500, "EUR"), "fr"))).toBe("15 €");
    expect(formatMoney(money(1500, "EUR"), "en")).toBe("€15");
  });

  it("formats DZD in French and Arabic", () => {
    expect(plain(formatMoney(money(150000, "DZD"), "fr"))).toBe("1 500 DA");
    expect(plain(formatMoney(money(150000, "DZD"), "ar"))).toBe("1.500 د.ج.");
  });

  it("keeps the decimals when there are some", () => {
    expect(plain(formatMoney(money(150050, "DZD"), "fr"))).toBe("1 500,50 DA");
    expect(formatMoney(money(1505, "EUR"), "en")).toBe("€15.05");
  });

  it("formats MAD and TND (3 decimals)", () => {
    expect(plain(formatMoney(money(9950, "MAD"), "fr"))).toContain("99,50");
    expect(plain(formatMoney(money(12500, "TND"), "fr"))).toContain("12,500");
  });

  it("keeps large amounts exact", () => {
    expect(toDecimalString(900719925474099, "DZD")).toBe("9007199254740.99");
  });
});

describe("minor units", () => {
  it("knows the decimals of each currency", () => {
    expect(minorUnitDigits("DZD")).toBe(2);
    expect(minorUnitDigits("TND")).toBe(3);
    expect(minorUnitDigits("JPY")).toBe(0);
  });

  it("refuses non-integer amounts", () => {
    expect(() => money(15.5, "EUR")).toThrow();
    expect(() => money(1, "eur")).toThrow();
  });

  it("formats negative amounts", () => {
    expect(toDecimalString(-5, "EUR")).toBe("-0.05");
  });
});

describe("arithmetic stays in integers", () => {
  it("0.10 + 0.20 is exactly 0.30", () => {
    expect(addMoney(money(10, "EUR"), money(20, "EUR"))).toEqual(money(30, "EUR"));
  });

  it("sums a list and multiplies by a quantity", () => {
    expect(sumMoney([money(150000, "DZD"), money(50000, "DZD")], "DZD").amount).toBe(200000);
    expect(multiplyMoney(money(1250, "DZD"), 3).amount).toBe(3750);
  });

  it("refuses to add different currencies", () => {
    expect(() => addMoney(money(1, "EUR"), money(1, "DZD"))).toThrow();
  });
});

describe("parseMoneyInput", () => {
  it.each([
    ["1500", "DZD", 150000],
    ["1 500,50", "DZD", 150050],
    ["15.5", "EUR", 1550],
    ["12,5", "TND", 12500],
    ["0", "DZD", 0],
  ])("%s %s -> %i", (input, currency, expected) => {
    expect(parseMoneyInput(input, currency)).toBe(expected);
  });

  it.each(["", "-5", "1,234", "abc", "1.2.3"])("rejects %s in EUR", (input) => {
    expect(parseMoneyInput(input, "EUR")).toBeNull();
  });
});
