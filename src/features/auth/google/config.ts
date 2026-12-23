import { z } from "zod";

type Env = Record<string, string | undefined>;

export type GoogleAuthConfig = { clientId: string; clientSecret: string; authorizeUrl: string; tokenUrl: string };

const keys = z.object({
  GOOGLE_AUTH_CLIENT_ID: z.string().trim().endsWith(".apps.googleusercontent.com"),
  GOOGLE_AUTH_CLIENT_SECRET: z.string().trim().min(10),
});

/** Stand-in for Google in the end-to-end tests. Only this machine is accepted. */
const localOrigin = z.string().regex(/^http:\/\/127\.0\.0\.1:\d+$/);

/**
 * "Continue with Google" settings, or null when missing or unusable: the button then stays hidden.
 * Also null on preview deployments, because Google only returns to the registered address.
 */
export function googleAuthConfig(env: Env = process.env): GoogleAuthConfig | null {
  if (env.VERCEL_ENV === "preview") return null;
  if (!env.GOOGLE_AUTH_CLIENT_ID && !env.GOOGLE_AUTH_CLIENT_SECRET) return null;
  const parsed = keys.safeParse(env);
  if (!parsed.success) {
    console.error("GOOGLE_AUTH_CLIENT_ID or GOOGLE_AUTH_CLIENT_SECRET is missing or malformed");
    return null;
  }
  const local = localOrigin.safeParse(env.GOOGLE_AUTH_EMULATOR_ORIGIN);
  return {
    clientId: parsed.data.GOOGLE_AUTH_CLIENT_ID,
    clientSecret: parsed.data.GOOGLE_AUTH_CLIENT_SECRET,
    authorizeUrl: local.success ? `${local.data}/authorize` : "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: local.success ? `${local.data}/token` : "https://oauth2.googleapis.com/token",
  };
}
