import { z } from "zod";

type Env = Record<string, string | undefined>;

/** PEM values pasted in a hosting dashboard often keep "\n" as two characters. */
const pem = z
  .string()
  .transform((v) => v.replace(/\\n/g, "\n").trim())
  .pipe(z.string().startsWith("-----BEGIN"));

const googleSchema = z.object({
  GOOGLE_WALLET_ISSUER_ID: z.string().trim().regex(/^\d{10,25}$/),
  GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL: z.string().trim().pipe(z.email()),
  // The console shows it with or without the "https://iam.googleapis.com/" in front.
  GOOGLE_WALLET_IDENTITY_PROVIDER: z
    .string()
    .trim()
    .transform((v) => v.replace(/^(https:)?\/\/iam\.googleapis\.com\//, ""))
    .pipe(z.string().regex(/^projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/)),
});

export type GoogleWalletConfig = { issuerId: string; clientEmail: string; identityProvider: string };

/**
 * Google Wallet settings, or null when missing or unusable: the button then stays hidden.
 * None of them is a secret: Vercel proves who it is to Google (see google-auth.ts).
 */
export function googleWalletConfig(env: Env = process.env): GoogleWalletConfig | null {
  if (!env.GOOGLE_WALLET_ISSUER_ID) return null;
  const parsed = googleSchema.safeParse(env);
  if (!parsed.success) {
    console.error("Google Wallet settings are invalid:", parsed.error.issues.map((i) => i.path.join(".")).join(", "));
    return null;
  }
  const e = parsed.data;
  return {
    issuerId: e.GOOGLE_WALLET_ISSUER_ID,
    clientEmail: e.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL,
    identityProvider: e.GOOGLE_WALLET_IDENTITY_PROVIDER,
  };
}

const appleSchema = z.object({
  APPLE_WALLET_PASS_TYPE_ID: z.string().trim().startsWith("pass."),
  APPLE_WALLET_TEAM_ID: z.string().trim().regex(/^[A-Z0-9]{10}$/),
  APPLE_WALLET_CERT: pem,
  APPLE_WALLET_KEY: pem,
  APPLE_WALLET_WWDR_CERT: pem,
  APPLE_WALLET_KEY_PASSPHRASE: z.string().optional(),
});

export type AppleWalletConfig = {
  passTypeId: string;
  teamId: string;
  cert: string;
  key: string;
  keyPassphrase?: string;
  wwdr: string;
};

/** Apple Wallet settings (needs an Apple Developer account), or null when missing. */
export function appleWalletConfig(env: Env = process.env): AppleWalletConfig | null {
  if (!env.APPLE_WALLET_PASS_TYPE_ID) return null;
  const parsed = appleSchema.safeParse(env);
  if (!parsed.success) {
    // Names of the bad variables only, never their values.
    console.error("Apple Wallet settings are invalid:", parsed.error.issues.map((i) => i.path.join(".")).join(", "));
    return null;
  }
  const e = parsed.data;
  return {
    passTypeId: e.APPLE_WALLET_PASS_TYPE_ID,
    teamId: e.APPLE_WALLET_TEAM_ID,
    cert: e.APPLE_WALLET_CERT,
    key: e.APPLE_WALLET_KEY,
    keyPassphrase: e.APPLE_WALLET_KEY_PASSPHRASE || undefined,
    wwdr: e.APPLE_WALLET_WWDR_CERT,
  };
}

/** Public address of the site: Google downloads the logo from it, and the QR code points to it. */
export function siteOrigin(requestOrigin: string, env: Env = process.env): string {
  return env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : requestOrigin;
}
