import { z } from "zod";

type Env = Record<string, string | undefined>;

/**
 * SMS leave from the shop's own Android phone and SIM card, through the free "SMS Gateway for
 * Android" app and its server (https://docs.sms-gate.app). Setup: docs/PHONE.md.
 */
export type GatewayConfig = { url: string; username: string; password: string };

/** Null when it is not set up: the SMS button then stays hidden. */
export function gatewayConfig(env: Env = process.env): GatewayConfig | null {
  const username = env.SMS_GATEWAY_USERNAME?.trim();
  const password = env.SMS_GATEWAY_PASSWORD?.trim();
  if (!username || !password) return null;
  // Another address only for tests, or for a server of our own.
  return { url: env.SMS_GATEWAY_URL?.trim() || "https://api.sms-gate.app/3rdparty/v1", username, password };
}

/** The message says why in one word, never to whom: it goes to the logs. */
export class GatewayError extends Error {}

/** Hands the message to the phone. A phone not seen for 2 hours is refused, instead of a promise it cannot keep. */
export async function sendSms(config: GatewayConfig, sms: { phone: string; text: string; validSeconds: number }): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${config.url}/messages?deviceActiveWithin=2`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${Buffer.from(`${config.username}:${config.password}`).toString("base64")}`,
      },
      // After `ttl` the phone drops the message: no code arrives once it is too old. 100 = before other messages.
      body: JSON.stringify({ textMessage: { text: sms.text }, phoneNumbers: [sms.phone], ttl: sms.validSeconds, priority: 100 }),
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
  } catch (error) {
    throw new GatewayError(error instanceof Error ? error.name : "NETWORK");
  }
  if (response.ok) return;
  const body = z.object({ error: z.string().regex(/^\w{1,40}$/) }).safeParse(await response.json().catch(() => null));
  throw new GatewayError(body.success ? body.data.error : `HTTP_${response.status}`);
}
