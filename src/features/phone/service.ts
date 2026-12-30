import { createHmac, randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { GatewayError, sendSms, type GatewayConfig } from "./gateway";

export type PhoneError =
  | "wait"
  | "too_many"
  | "daily_limit"
  | "nothing_to_confirm"
  | "send_failed"
  | "wrong_code"
  | "code_expired"
  | "unexpected";

export type PhoneResult = { ok: true } | { ok: false; error: PhoneError };

/** Same duration as in check_phone_sms and in the text of the SMS. */
const CODE_VALID_SECONDS = 10 * 60;

const reservation = z.union([
  z.object({ phone: z.string() }),
  z.object({ error: z.enum(["wait", "too_many", "daily_limit", "nothing_to_confirm"]) }),
]);

/** Keyed hash: reading the database does not give the code. */
function hash(profileId: string, code: string): string {
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "").update(`phone-sms ${profileId} ${code}`).digest("hex");
}

/** Sends a code to the account's own number, within the limits kept by the database. */
export async function sendPhoneSms(params: {
  admin: SupabaseClient;
  config: GatewayConfig;
  profileId: string;
  text: (code: string) => string;
}): Promise<PhoneResult> {
  const code = randomInt(1_000_000).toString().padStart(6, "0");
  const { data, error } = await params.admin.rpc("reserve_phone_sms", {
    p_profile_id: params.profileId,
    p_code_hash: hash(params.profileId, code),
  });
  if (error) throw error;
  const reserved = reservation.parse(data);
  if ("error" in reserved) return { ok: false, error: reserved.error };
  try {
    await sendSms(params.config, { phone: reserved.phone, text: params.text(code), validSeconds: CODE_VALID_SECONDS });
  } catch (cause) {
    console.error("SMS not sent:", cause instanceof GatewayError ? cause.message : "unexpected error");
    return { ok: false, error: "send_failed" };
  }
  return { ok: true };
}

export async function confirmPhoneSms(params: { admin: SupabaseClient; profileId: string; code: string }): Promise<PhoneResult> {
  const code = normalizeCode(params.code);
  if (!code) return { ok: false, error: "wrong_code" };
  const { data, error } = await params.admin.rpc("check_phone_sms", {
    p_profile_id: params.profileId,
    p_code_hash: hash(params.profileId, code),
  });
  if (error) throw error;
  const result = z.enum(["ok", "wrong_code", "code_expired"]).parse(data);
  return result === "ok" ? { ok: true } : { ok: false, error: result };
}

/** Six digits, typed with or without spaces, in Latin or Arabic digits. */
export function normalizeCode(input: string): string | null {
  const digits = input
    .replace(/[\s-]/g, "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  return /^[0-9]{6}$/.test(digits) ? digits : null;
}
