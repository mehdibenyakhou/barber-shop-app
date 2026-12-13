import { describe, expect, it } from "vitest";
import { isPhoneAuthEmail, normalizePhone, parseIdentifier, phoneAuthEmail } from "@/lib/auth/identifier";

describe("normalizePhone", () => {
  it.each([
    ["0555123456", "+213555123456"],
    ["0555 12 34 56", "+213555123456"],
    ["05-55-12-34-56", "+213555123456"],
    ["+213555123456", "+213555123456"],
    ["00213555123456", "+213555123456"],
    ["+33 6 12 34 56 78", "+33612345678"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(["555123456", "abc", "0", "+0123456789", "+2135551234567890", ""])("rejects %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe("parseIdentifier", () => {
  it("reads an email, lower-cased", () => {
    expect(parseIdentifier(" Nom@Exemple.com ")).toEqual({ kind: "email", email: "nom@exemple.com" });
  });

  it("reads a local phone number", () => {
    expect(parseIdentifier("0555 12 34 56")).toEqual({ kind: "phone", phone: "+213555123456" });
  });

  it("rejects garbage", () => {
    expect(parseIdentifier("not@valid")).toBeNull();
    expect(parseIdentifier("hello")).toBeNull();
  });
});

describe("phoneAuthEmail", () => {
  it("builds an internal .invalid address", () => {
    expect(phoneAuthEmail("+213555123456")).toBe("213555123456@phone.invalid");
    expect(isPhoneAuthEmail("213555123456@phone.invalid")).toBe(true);
    expect(isPhoneAuthEmail("nom@exemple.com")).toBe(false);
  });

  it("refuses a non-normalized phone", () => {
    expect(() => phoneAuthEmail("0555123456")).toThrow();
  });
});
