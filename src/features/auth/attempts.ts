import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseIdentifier } from "@/lib/auth/identifier";

/**
 * Wrong passwords allowed in 15 minutes. The first limit stops guessing on one account; the second
 * stops trying many accounts, and is higher because a whole shop or a mobile network can share one
 * address.
 */
export const SIGN_IN_LIMITS = { sameAccount: 8, visitor: 30, windowSeconds: 15 * 60 } as const;
/** Accounts one address may ask for in an hour. */
export const SIGN_UP_LIMITS = { visitor: 10, windowSeconds: 60 * 60 } as const;

/** Bookings without an account: per address in an hour, whoever they are for, and per phone number. */
export const GUEST_LIMITS = { visitor: 10, phone: 3, windowSeconds: 60 * 60 } as const;

type Buckets = { name: string; limit: number }[];
export type Attempt = { allowed: boolean; id: string | null };

/** Keyed hash: the database never holds an address, an e-mail or a phone number. */
function hash(value: string): string {
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "").update(value).digest("base64url");
}

async function take(admin: SupabaseClient, buckets: Buckets, windowSeconds: number): Promise<Attempt> {
  const { data, error } = await admin.rpc("take_auth_attempt", {
    p_buckets: buckets.map((b) => b.name),
    p_limits: buckets.map((b) => b.limit),
    p_window_seconds: windowSeconds,
  });
  if (error) {
    // Counting is an extra protection: a fault in it must not lock everybody out.
    console.error("Login attempt not counted:", error.message);
    return { allowed: true, id: null };
  }
  return typeof data === "string" ? { allowed: true, id: data } : { allowed: false, id: null };
}

const uncounted: Attempt = { allowed: true, id: null };

export async function takeSignInAttempt(admin: SupabaseClient, visitor: string | null, identifier: string): Promise<Attempt> {
  if (visitor === null) return uncounted;
  // 0550…, +213550… and 00213550… are the same account.
  const parsed = parseIdentifier(identifier);
  if (!parsed) return uncounted; // refused later without checking a password
  const account = parsed.kind === "email" ? parsed.email : parsed.phone;
  return take(
    admin,
    [
      { name: `in:${hash(`${visitor} ${account}`)}`, limit: SIGN_IN_LIMITS.sameAccount },
      { name: `in:${hash(visitor)}`, limit: SIGN_IN_LIMITS.visitor },
    ],
    SIGN_IN_LIMITS.windowSeconds,
  );
}

export async function takeSignUpAttempt(admin: SupabaseClient, visitor: string | null): Promise<Attempt> {
  if (visitor === null) return uncounted;
  return take(admin, [{ name: `up:${hash(visitor)}`, limit: SIGN_UP_LIMITS.visitor }], SIGN_UP_LIMITS.windowSeconds);
}

export async function takeGuestBookingAttempt(admin: SupabaseClient, visitor: string | null, phone: string): Promise<Attempt> {
  if (visitor === null) return uncounted;
  return take(
    admin,
    [
      { name: `guest:${hash(visitor)}`, limit: GUEST_LIMITS.visitor },
      { name: `guest-phone:${hash(phone)}`, limit: GUEST_LIMITS.phone },
    ],
    GUEST_LIMITS.windowSeconds,
  );
}

/** After a success: good logins are never counted. */
export async function giveBackAttempt(admin: SupabaseClient, attempt: Attempt): Promise<void> {
  if (!attempt.id) return;
  const { error } = await admin.rpc("give_back_auth_attempt", { p_attempt_id: attempt.id });
  if (error) console.error("Login attempt not given back:", error.message);
}
