import { describe, expect, it } from "vitest";
import { signUpSchema } from "@/features/auth/schemas";

const base = { locale: "fr", fullName: "Ali", identifier: "0555123456", password: "Password123!" };

describe("signUpSchema", () => {
  it("takes a phone number or an e-mail, and asks for nothing more", () => {
    expect(signUpSchema.parse(base)).toMatchObject({ phone: "+213555123456", email: undefined });
    expect(signUpSchema.parse({ ...base, identifier: " Ali@Example.com " })).toMatchObject({ phone: undefined, email: "ali@example.com" });
  });

  it("rejects a short password", () => {
    const result = signUpSchema.safeParse({ ...base, password: "short" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("password_too_short");
  });

  it.each(["", "12", "ali@"])("rejects %j as an identifier", (identifier) => {
    const result = signUpSchema.safeParse({ ...base, identifier });
    expect(result.error?.issues[0]?.message).toBe("invalid_identifier");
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
