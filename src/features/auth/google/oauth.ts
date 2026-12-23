import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { GoogleAuthConfig } from "./config";

export const CALLBACK_PATH = "/api/auth/google/callback";

export type GoogleIdentity = {
  sub: string;
  email: string;
  name: string;
  /**
   * Google runs this mailbox (Gmail or a Google Workspace), so the person holds it today. Any other
   * address was only checked once, when the Google account was made.
   */
  ownsEmail: boolean;
};

/** One-time values that tie Google's answer to the browser that asked. */
export type FlowSecrets = { state: string; nonce: string; verifier: string };

const random = () => randomBytes(32).toString("base64url");

export function newFlowSecrets(): FlowSecrets {
  return { state: random(), nonce: random(), verifier: random() };
}

export function sameText(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

export function authorizeUrl(config: GoogleAuthConfig, origin: string, flow: FlowSecrets, locale: string): string {
  const url = new URL(config.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: `${origin}${CALLBACK_PATH}`,
    response_type: "code",
    scope: "openid email profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
    hl: locale,
  }).toString();
  return url.toString();
}

const claimsSchema = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string().min(1).max(255),
  email: z.email(),
  email_verified: z.literal(true),
  name: z.string().optional(),
  hd: z.string().optional(),
});

/**
 * Trades Google's one-time code for the person's identity. The ID token comes straight from
 * Google over HTTPS, in answer to our client secret, so its content is checked but its
 * signature is not needed (OpenID Connect Core 3.1.3.7).
 */
export async function exchangeCode(
  config: GoogleAuthConfig,
  origin: string,
  code: string,
  flow: FlowSecrets,
  now = Date.now(),
): Promise<GoogleIdentity> {
  const response = await fetch(config.tokenUrl, {
    method: "POST",
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      code_verifier: flow.verifier,
      grant_type: "authorization_code",
      redirect_uri: `${origin}${CALLBACK_PATH}`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await response.json().catch(() => ({}))) as { id_token?: unknown; error?: unknown };
  // Google's error code only (invalid_client, redirect_uri_mismatch…): never the tokens.
  if (!response.ok) throw new Error(`token request refused: ${response.status} ${String(body.error ?? "")}`);

  const payload = String(body.id_token ?? "").split(".")[1] ?? "";
  const claims = claimsSchema.parse(JSON.parse(Buffer.from(payload, "base64url").toString() || "null"));
  if (claims.aud !== config.clientId) throw new Error("ID token made for another application");
  if (claims.exp * 1000 <= now) throw new Error("ID token expired");
  if (!sameText(claims.nonce, flow.nonce)) throw new Error("ID token of another sign-in");
  const email = claims.email.toLowerCase();
  return {
    sub: claims.sub,
    email,
    name: (claims.name ?? "").trim().slice(0, 120),
    ownsEmail: email.endsWith("@gmail.com") || Boolean(claims.hd),
  };
}
