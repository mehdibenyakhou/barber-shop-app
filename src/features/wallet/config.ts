import { z } from "zod";

type Env = Record<string, string | undefined>;

/** PEM values pasted in a hosting dashboard often keep "\n" as two characters. */
const pem = z
  .string()
  .transform((v) => v.replace(/\\n/g, "\n").trim())
  .pipe(z.string().startsWith("-----BEGIN"));

const serviceAccount = z.object({ client_email: z.email(), private_key: pem });

export type GoogleWalletConfig = { issuerId: string; clientEmail: string; privateKey: string };

/** Google Wallet settings, or null when missing or unusable: the button then stays hidden. */
export function googleWalletConfig(env: Env = process.env): GoogleWalletConfig | null {
  const issuerId = z.string().regex(/^\d{10,25}$/).safeParse(env.GOOGLE_WALLET_ISSUER_ID?.trim());
  const json = env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON;
  if (!issuerId.success || !json) return null;
  try {
    const account = serviceAccount.parse(JSON.parse(json));
    return { issuerId: issuerId.data, clientEmail: account.client_email, privateKey: account.private_key };
  } catch {
    // Never log the value: it holds a private key.
    console.error("GOOGLE_WALLET_SERVICE_ACCOUNT_JSON is not a valid service account key");
    return null;
  }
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
