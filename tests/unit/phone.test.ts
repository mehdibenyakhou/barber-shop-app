import { describe, expect, it } from "vitest";
import { firebaseConfig } from "@/features/phone/firebase";
import { normalizeCode } from "@/features/phone/service";

describe("SMS code typed by the client", () => {
  it("accepts spaces and Arabic digits", () => {
    expect(normalizeCode(" 123 456 ")).toBe("123456");
    expect(normalizeCode("١٢٣٤٥٦")).toBe("123456");
    expect(normalizeCode("۱۲۳۴۵۶")).toBe("123456");
  });

  it("refuses anything else", () => {
    for (const code of ["", "12345", "1234567", "12345a"]) expect(normalizeCode(code), code).toBeNull();
  });
});

describe("Firebase settings", () => {
  it("SMS stay off without a key", () => {
    expect(firebaseConfig({})).toBeNull();
    expect(firebaseConfig({ FIREBASE_API_KEY: " " })).toBeNull();
  });

  it("calls Google, or a local stand-in", () => {
    expect(firebaseConfig({ FIREBASE_API_KEY: "k" })?.baseUrl).toBe("https://identitytoolkit.googleapis.com/v1");
    expect(firebaseConfig({ FIREBASE_API_KEY: "k", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" })?.baseUrl).toBe(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1",
    );
  });
});
