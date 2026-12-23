import { z } from "zod";
import type { Locale } from "@/i18n/routing";

type Env = Record<string, string | undefined>;

/**
 * Firebase (Google Identity Toolkit) sends and checks the SMS codes, called from our server
 * only. Its own browser library would publish the API key, and anyone could then send SMS
 * past our daily limit: Google bills every message after the 10 free ones of the day.
 */
export type FirebaseConfig = { apiKey: string; baseUrl: string };

/** Null when there is no key: the SMS button then stays hidden. */
export function firebaseConfig(env: Env = process.env): FirebaseConfig | null {
  const apiKey = env.FIREBASE_API_KEY?.trim();
  if (!apiKey) return null;
  // Same variable as Google's own tools: a local fake of the service, for tests.
  const emulator = env.FIREBASE_AUTH_EMULATOR_HOST;
  return {
    apiKey,
    baseUrl: emulator ? `http://${emulator}/identitytoolkit.googleapis.com/v1` : "https://identitytoolkit.googleapis.com/v1",
  };
}

export class FirebaseError extends Error {}

async function call(config: FirebaseConfig, path: string, init: RequestInit = {}): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/${path}`, {
      ...init,
      // In a header, not in the address: addresses end up in logs and error messages.
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": config.apiKey, ...init.headers },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
  } catch (error) {
    throw new FirebaseError(error instanceof Error ? error.name : "NETWORK");
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body;
  const parsed = z.object({ error: z.object({ message: z.string() }) }).safeParse(body);
  // "INVALID_CODE", or "BILLING_NOT_ENABLED : some explanation": keep the code only.
  throw new FirebaseError((parsed.success && /^[A-Z_]+/.exec(parsed.data.error.message)?.[0]) || `HTTP_${response.status}`);
}

/** Public key of the "are you a robot" check that Google asks for before each SMS. */
export async function recaptchaSiteKey(config: FirebaseConfig): Promise<string> {
  return z.object({ recaptchaSiteKey: z.string() }).parse(await call(config, "recaptchaParams")).recaptchaSiteKey;
}

/** Sends the SMS; returns Google's session, needed to check the code. */
export async function sendVerificationCode(
  config: FirebaseConfig,
  params: { phone: string; recaptchaToken: string; locale: Locale },
): Promise<string> {
  const body = await call(config, "accounts:sendVerificationCode", {
    method: "POST",
    headers: { "X-Firebase-Locale": params.locale },
    body: JSON.stringify({ phoneNumber: params.phone, recaptchaToken: params.recaptchaToken }),
  });
  return z.object({ sessionInfo: z.string().min(1) }).parse(body).sessionInfo;
}

/** The phone number this code was sent to, or null when the code is wrong or too old. */
export async function checkVerificationCode(
  config: FirebaseConfig,
  params: { sessionInfo: string; code: string },
): Promise<{ phone: string } | { error: "wrong_code" | "code_expired" }> {
  let body: unknown;
  try {
    body = await call(config, "accounts:signInWithPhoneNumber", { method: "POST", body: JSON.stringify(params) });
  } catch (error) {
    if (error instanceof FirebaseError && error.message === "INVALID_CODE") return { error: "wrong_code" };
    if (error instanceof FirebaseError && ["SESSION_EXPIRED", "INVALID_SESSION_INFO"].includes(error.message)) return { error: "code_expired" };
    throw error;
  }
  const account = z.object({ phoneNumber: z.string(), idToken: z.string() }).parse(body);
  // Checking a code creates an account at Google, which we do not use: remove it (best effort).
  await call(config, "accounts:delete", { method: "POST", body: JSON.stringify({ idToken: account.idToken }) }).catch(() => {
    console.error("Firebase account not deleted after a phone confirmation");
  });
  return { phone: account.phoneNumber };
}
