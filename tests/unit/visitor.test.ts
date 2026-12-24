import { describe, expect, it } from "vitest";
import { visitorKey } from "@/features/auth/visitor";

const key = (values: Record<string, string>) => visitorKey(new Headers(values));

describe("visitorKey", () => {
  it("reads the address Vercel gives before any other", () => {
    expect(key({ "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "198.51.100.1" })).toBe("203.0.113.7");
    expect(key({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" })).toBe("198.51.100.1");
  });

  it("counts one IPv6 connection as one visitor, however it is written", () => {
    const same = ["2001:db8:1:2::1", "2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd", "2001:DB8:1:2:0:0:0:9"];
    expect(new Set(same.map((ip) => key({ "x-forwarded-for": ip })))).toEqual(new Set(["2001:db8:1:2::/64"]));
    expect(key({ "x-forwarded-for": "2001:db8:1:3::1" })).toBe("2001:db8:1:3::/64");
    expect(key({ "x-forwarded-for": "2001:db8::1" })).toBe("2001:db8:0:0::/64");
  });

  it("reads an IPv4 address written as IPv6", () => {
    expect(key({ "x-forwarded-for": "::ffff:203.0.113.7" })).toBe("203.0.113.7");
  });

  it("does not count this machine, and counts missing addresses together", () => {
    for (const ip of ["127.0.0.1", "::1", "::ffff:127.0.0.1"]) expect(key({ "x-forwarded-for": ip })).toBeNull();
    expect(key({})).toBe("unknown");
    expect(key({ "x-forwarded-for": "not-an-address" })).toBe("unknown");
  });
});
