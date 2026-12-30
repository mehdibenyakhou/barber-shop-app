import { afterEach, describe, expect, it, vi } from "vitest";
import { googleAuthConfig } from "@/features/auth/google/config";
import { authorizeUrl, exchangeCode, newFlowSecrets } from "@/features/auth/google/oauth";
import { seal, unseal } from "@/features/auth/google/signed";
import { safeNext } from "@/features/auth/schemas";

const env = { GOOGLE_AUTH_CLIENT_ID: "id.apps.googleusercontent.com", GOOGLE_AUTH_CLIENT_SECRET: "a-client-secret" };
const config = googleAuthConfig(env)!;
const SITE = "https://salon.example";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("settings", () => {
  it("stay off without both keys, and on preview deployments", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(googleAuthConfig({})).toBeNull();
    expect(googleAuthConfig({ GOOGLE_AUTH_CLIENT_ID: env.GOOGLE_AUTH_CLIENT_ID })).toBeNull();
    expect(googleAuthConfig({ ...env, GOOGLE_AUTH_CLIENT_ID: "not-an-id" })).toBeNull();
    expect(googleAuthConfig({ ...env, VERCEL_ENV: "preview" })).toBeNull();
    expect(googleAuthConfig({ ...env, VERCEL_ENV: "production" })).not.toBeNull();
  });

  it("only accept a stand-in for Google on this machine", () => {
    for (const GOOGLE_AUTH_EMULATOR_ORIGIN of ["https://evil.example", "http://127.0.0.1:1@evil.example", "http://127.0.0.1.evil.example:80"]) {
      expect(googleAuthConfig({ ...env, GOOGLE_AUTH_EMULATOR_ORIGIN })!.tokenUrl).toBe("https://oauth2.googleapis.com/token");
    }
  });
});

describe("sealed cookies", () => {
  const value = seal("secret", "flow", { a: 1 }, 60, 0);
  it("open only unchanged, in time, with the same key and purpose", () => {
    expect(unseal("secret", "flow", value, 59_000)).toEqual({ a: 1 });
    expect(unseal("secret", "flow", value, 61_000)).toBeNull();
    expect(unseal("other", "flow", value, 0)).toBeNull();
    expect(unseal("secret", "pending", value, 0)).toBeNull();
    const forged = `${Buffer.from('{"data":{"a":2},"exp":9999999999999}').toString("base64url")}.${value.split(".")[1]}`;
    for (const bad of [undefined, "", "x", "x.y", `${value}.z`, forged]) expect(unseal("secret", "flow", bad, 0)).toBeNull();
  });
});

describe("Google's answer", () => {
  const flow = newFlowSecrets();
  const good = {
    iss: "https://accounts.google.com", aud: config.clientId, exp: 2_000, nonce: flow.nonce,
    sub: "123", email: "Amine@Gmail.com", email_verified: true, name: " Amine ",
  };
  const answer = (claims: object, status = 200) =>
    vi.stubGlobal("fetch", async () =>
      Response.json({ id_token: `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s` }, { status }));
  const exchange = () => exchangeCode(config, SITE, "code", flow, 1_000_000);

  it("gives the person's identity", async () => {
    answer(good);
    expect(await exchange()).toEqual({ sub: "123", email: "amine@gmail.com", name: "Amine", ownsEmail: true });
  });

  it("says whether Google runs the mailbox", async () => {
    const cases = [
      [{ email: "a@salon.example", hd: "salon.example" }, true],
      [{ email: "a@yahoo.example" }, false],
      [{ email: "a@gmail.com.evil.example" }, false],
    ] as const;
    for (const [change, ownsEmail] of cases) {
      answer({ ...good, ...change });
      expect((await exchange()).ownsEmail, change.email).toBe(ownsEmail);
    }
  });

  it("is refused when any check fails", async () => {
    const bad = [{ iss: "https://evil.example" }, { aud: "other" }, { exp: 1_000 }, { nonce: "other" }, { email_verified: false }, { sub: "" }];
    for (const change of bad) {
      answer({ ...good, ...change });
      await expect(exchange(), JSON.stringify(change)).rejects.toThrow();
    }
    answer(good, 400);
    await expect(exchange()).rejects.toThrow("400");
  });

  it("is asked for with one-time values and our own return address", () => {
    const params = new URL(authorizeUrl(config, SITE, flow, "ar")).searchParams;
    expect(params.get("redirect_uri")).toBe(`${SITE}/api/auth/google/callback`);
    expect(params.get("scope")).toBe("openid email profile");
    expect(params.get("state")).toBe(flow.state);
    expect(params.get("code_challenge_method")).toBe("S256");
    expect(params.toString()).not.toContain(flow.verifier);
  });
});

it("never returns to another site after the sign-in", () => {
  for (const bad of ["https://evil.example", "//evil.example", "/api/x", "/frx", "javascript:alert(1)", "/fr/..//evil.example", "/fr/\\evil.example", "/fr/%2e%2e//evil.example", "/fr//evil.example"]) {
    expect(safeNext.parse(bad), bad).toBeUndefined();
  }
  for (const good of ["/fr", "/ar/", "/fr/my-bookings", "/fr/book?service=1&time=2027-01-04T10:00:00.000Z"]) expect(safeNext.parse(good)).toBe(good);
});
