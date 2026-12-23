import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { locales } from "@/i18n/routing";
import type { GoogleAuthConfig } from "./config";
import { seal, unseal } from "./signed";

const MAX_AGE = 10 * 60;

const schemas = {
  /** Between our site and Google's answer. */
  flow: z.object({
    state: z.string(),
    nonce: z.string(),
    verifier: z.string(),
    locale: z.enum(locales),
    next: z.string().optional(),
  }),
  /**
   * One question left after Google: "link" asks for the account's password, "password" offers to
   * choose a new one.
   */
  pending: z.object({ step: z.enum(["link", "password"]), sub: z.string(), email: z.string(), next: z.string().optional() }),
};
type Purpose = keyof typeof schemas;
type Data<P extends Purpose> = z.infer<(typeof schemas)[P]>;

const nameOf = (purpose: Purpose) => `google-auth-${purpose}`;

export async function saveGoogleCookie<P extends Purpose>(config: GoogleAuthConfig, purpose: P, data: Data<P>) {
  (await cookies()).set(nameOf(purpose), seal(config.clientSecret, purpose, data, MAX_AGE), {
    httpOnly: true,
    // "lax" still sends it when Google redirects back to us.
    sameSite: "lax",
    secure: process.env.VERCEL_ENV !== undefined,
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function readGoogleCookie<P extends Purpose>(config: GoogleAuthConfig, purpose: P): Promise<Data<P> | null> {
  const value = (await cookies()).get(nameOf(purpose))?.value;
  // The expiry check reads the clock: keep it out of prerendering.
  await io();
  const parsed = schemas[purpose].safeParse(unseal(config.clientSecret, purpose, value));
  return parsed.success ? (parsed.data as Data<P>) : null;
}

export async function clearGoogleCookie(purpose: Purpose) {
  (await cookies()).delete(nameOf(purpose));
}
