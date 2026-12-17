import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Constants, type Database } from "@/lib/supabase/database.types";

/** Every column name of the generated database types (all schemas, all tables). */
function columnNames(): string[] {
  const source = readFileSync("src/lib/supabase/database.types.ts", "utf8");
  return [...new Set([...source.matchAll(/"(\w+)"\??:/g)].map((m) => m[1]!.toLowerCase()))];
}

const CARD_WORDS = /^(card_?number|pan|cvv|cvc|cvv2|card_?expir\w*|expiry\w*|exp_(month|year)|card_?holder\w*|iban|security_code)$/;

describe("no card data in the schema (T15)", () => {
  it("has no column that could hold card numbers, expiry dates or codes", () => {
    const columns = columnNames();
    expect(columns).toContain("tip_amount"); // the scan does see the payments table
    expect(columns.filter((c) => CARD_WORDS.test(c))).toEqual([]);
  });

  it("no migration creates such a column", () => {
    const dir = "supabase/migrations";
    for (const file of readdirSync(dir)) {
      const sql = readFileSync(join(dir, file), "utf8").toLowerCase();
      expect(sql, file).not.toMatch(/\b(card_?number|cvv|cvc|card_?expir\w*|security_code)\b/);
    }
  });

  it("payment methods are recorded, not processed", () => {
    const methods: readonly Database["public"]["Enums"]["payment_method"][] = Constants.public.Enums.payment_method;
    expect([...methods].sort()).toEqual(["card", "cash", "other"]);
  });
});
