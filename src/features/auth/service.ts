import type { SupabaseClient } from "@supabase/supabase-js";
import { parseIdentifier, phoneAuthEmail } from "@/lib/auth/identifier";

export type AuthError =
  | "invalid_credentials"
  | "invalid_identifier"
  | "phone_taken"
  | "email_taken"
  | "forbidden"
  | "too_many_attempts"
  | "too_many_sign_ups"
  | "robot"
  | "unexpected";

export type AuthResult = { ok: true } | { ok: false; error: AuthError };

/** Auth email of the account that owns this phone number (server-side lookup, secret key). */
async function authEmailForPhone(admin: SupabaseClient, phone: string): Promise<string | null> {
  const { data, error } = await admin.rpc("auth_email_for_phone", { p_phone: phone });
  if (error) throw error;
  return typeof data === "string" ? data : null;
}

/** Signs in with an email or a phone number + password. No SMS or email is sent. */
export async function signInWithIdentifier(params: {
  supabase: SupabaseClient;
  admin: SupabaseClient;
  identifier: string;
  password: string;
}): Promise<AuthResult> {
  const parsed = parseIdentifier(params.identifier);
  if (!parsed) return { ok: false, error: "invalid_identifier" };

  const email =
    parsed.kind === "email" ? parsed.email : await authEmailForPhone(params.admin, parsed.phone);
  // Same answer for an unknown phone and a wrong password: no account enumeration.
  if (!email) return { ok: false, error: "invalid_credentials" };

  const { error } = await params.supabase.auth.signInWithPassword({
    email,
    password: params.password,
  });
  return error ? { ok: false, error: "invalid_credentials" } : { ok: true };
}

/**
 * Creates a *client* account and signs it in. The database trigger ignores any role in metadata.
 * The account is made with the secret key, so public sign-up can stay closed in Supabase:
 * scripts cannot go around our checks by calling Supabase directly.
 */
export async function signUpClient(params: {
  supabase: SupabaseClient;
  admin: SupabaseClient;
  shopSlug: string;
  /** At least one of phone and email. */
  input: { locale: string; fullName: string; password: string; phone?: string; email?: string };
}): Promise<AuthResult> {
  const { input } = params;
  const email = input.email ?? (input.phone && phoneAuthEmail(input.phone));
  if (!email) return { ok: false, error: "invalid_identifier" };

  if (input.phone && (await authEmailForPhone(params.admin, input.phone))) {
    return { ok: false, error: "phone_taken" };
  }

  const { error } = await params.admin.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true, // no e-mail is sent, as before
    user_metadata: {
      shop_slug: params.shopSlug,
      full_name: input.fullName,
      phone: input.phone,
      locale: input.locale,
    },
  });
  if (error) {
    const taken = error.code === "user_already_exists" || error.code === "email_exists";
    return { ok: false, error: taken ? "email_taken" : "unexpected" };
  }

  const { error: signInError } = await params.supabase.auth.signInWithPassword({ email, password: input.password });
  return signInError ? { ok: false, error: "unexpected" } : { ok: true };
}

/**
 * Owner resets the password of a barber or client of the same shop
 * (needed while there is no SMS provider for self-service resets).
 */
export async function resetPasswordForShopUser(params: {
  supabase: SupabaseClient;
  admin: SupabaseClient;
  targetUserId: string;
  newPassword: string;
}): Promise<AuthResult> {
  const { data: userData } = await params.supabase.auth.getUser();
  const callerId = userData.user?.id;
  if (!callerId) return { ok: false, error: "forbidden" };

  const { data: caller } = await params.supabase
    .from("profiles")
    .select("role, shop_id")
    .eq("id", callerId)
    .single();
  if (!caller || caller.role !== "owner") return { ok: false, error: "forbidden" };

  // RLS only returns profiles of the caller's own shop.
  const { data: target } = await params.supabase
    .from("profiles")
    .select("id, role, shop_id")
    .eq("id", params.targetUserId)
    .maybeSingle();
  if (!target || target.shop_id !== caller.shop_id) return { ok: false, error: "forbidden" };
  // An owner account can never take over another owner account.
  if (target.role === "owner" && target.id !== callerId) return { ok: false, error: "forbidden" };

  const { error } = await params.admin.auth.admin.updateUserById(params.targetUserId, {
    password: params.newPassword,
  });
  if (error) return { ok: false, error: "unexpected" };
  // A Google account linked earlier must not outlive the reset: only the holder of the account's
  // own address, or of the new password, can link again.
  const { error: unlinkError } = await params.admin.from("google_accounts").delete().eq("profile_id", params.targetUserId);
  return unlinkError ? { ok: false, error: "unexpected" } : { ok: true };
}
