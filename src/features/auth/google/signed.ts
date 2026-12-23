import { createHmac, timingSafeEqual } from "node:crypto";

/** What the cookie is for: a value signed for one purpose is refused for another. */
type Purpose = "flow" | "pending";

function signature(secret: string, purpose: Purpose, body: string): Buffer {
  return createHmac("sha256", secret).update(`google-auth:${purpose}:${body}`).digest();
}

/** Text for a cookie the browser can carry but not change. */
export function seal(secret: string, purpose: Purpose, data: object, maxAgeSeconds: number, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ data, exp: now + maxAgeSeconds * 1000 })).toString("base64url");
  return `${body}.${signature(secret, purpose, body).toString("base64url")}`;
}

/** The sealed data, or null when missing, changed, expired or made for something else. */
export function unseal(secret: string, purpose: Purpose, value: string | undefined, now = Date.now()): unknown {
  const [body, mac, extra] = value?.split(".") ?? [];
  if (!body || !mac || extra !== undefined) return null;
  const given = Buffer.from(mac, "base64url");
  const expected = signature(secret, purpose, body);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const { data, exp } = JSON.parse(Buffer.from(body, "base64url").toString()) as { data: unknown; exp: number };
  return exp > now ? data : null;
}
