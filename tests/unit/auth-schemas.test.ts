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
