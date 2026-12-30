import { describe, expect, it } from "vitest";
import { gatewayConfig } from "@/features/phone/gateway";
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

describe("SMS gateway settings", () => {
  it("SMS stay off without both the username and the password", () => {
    expect(gatewayConfig({})).toBeNull();
    expect(gatewayConfig({ SMS_GATEWAY_USERNAME: "u", SMS_GATEWAY_PASSWORD: " " })).toBeNull();
  });

  it("uses the app's server unless told otherwise", () => {
    const keys = { SMS_GATEWAY_USERNAME: "u", SMS_GATEWAY_PASSWORD: "p" };
    expect(gatewayConfig(keys)?.url).toBe("https://api.sms-gate.app/3rdparty/v1");
    expect(gatewayConfig({ ...keys, SMS_GATEWAY_URL: "http://127.0.0.1:9099" })?.url).toBe("http://127.0.0.1:9099");
  });
});
