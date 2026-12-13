import { describe, expect, it } from "vitest";
import { signUpSchema } from "@/features/auth/schemas";

const base = { locale: "fr", fullName: "Ali", phone: "0555123456", password: "Password123!" };

describe("signUpSchema", () => {
  it("normalizes the phone and drops an empty email", () => {
    const result = signUpSchema.parse({ ...base, email: "" });
    expect(result.phone).toBe("+213555123456");
    expect(result.email).toBeUndefined();
  });

  it("rejects a short password", () => {
    const result = signUpSchema.safeParse({ ...base, password: "short" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("password_too_short");
  });

  it("rejects an invalid phone", () => {
    const result = signUpSchema.safeParse({ ...base, phone: "12" });
    expect(result.error?.issues[0]?.message).toBe("invalid_phone");
  });
});

describe("signInSchema next", () => {
  const base = { locale: "fr", identifier: "a@b.co", password: "x" };
  it("keeps a same-site path", async () => {
    const { signInSchema } = await import("@/features/auth/schemas");
    expect(signInSchema.parse({ ...base, next: "/fr/book?service=1" }).next).toBe("/fr/book?service=1");
  });
  it.each(["https://evil.example", "//evil.example", "/de/x", "javascript:alert(1)"])("drops %s", async (next) => {
    const { signInSchema } = await import("@/features/auth/schemas");
    expect(signInSchema.parse({ ...base, next }).next).toBeUndefined();
  });
});
