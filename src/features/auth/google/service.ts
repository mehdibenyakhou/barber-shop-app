import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { signInWithIdentifier, type AuthResult } from "../service";
import type { GoogleIdentity } from "./oauth";

/** Profile opened by this Google account, or null when it was never linked. */
export async function profileForGoogle(admin: SupabaseClient, sub: string): Promise<string | null> {
  const { data, error } = await admin.from("google_accounts").select("profile_id").eq("google_sub", sub).maybeSingle();
  if (error) throw error;
  return data?.profile_id ?? null;
}

/**
 * Opens a session for a profile whose Google account was just checked. The one-time token is
 * created and used here: no e-mail is sent and the browser never sees it.
 */
export async function openSession(supabase: SupabaseClient, admin: SupabaseClient, profileId: string): Promise<void> {
  const { data: found, error: userError } = await admin.auth.admin.getUserById(profileId);
  if (userError) throw userError;
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: found.user.email!,
  });
  if (linkError) throw linkError;
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: "email" });
  if (error) throw error;
  if (data.user?.id !== profileId) {
    await supabase.auth.signOut({ scope: "local" });
    throw new Error("session opened for another account");
  }
}

const link = (admin: SupabaseClient, profileId: string, sub: string) =>
  admin.from("google_accounts").upsert({ profile_id: profileId, google_sub: sub }, { onConflict: "profile_id" });

export type GoogleEntry =
  | { kind: "open"; profileId: string; passwordRemoved: boolean }
  /** An account uses this address, and Google cannot vouch that the person still holds it. */
  | { kind: "ask_password" };

/**
 * The account this Google account opens, made or linked on the first visit. Nothing is asked:
 * Google gives the name and the address.
 */
export async function enterWithGoogle(params: {
  admin: SupabaseClient;
  shopSlug: string;
  google: GoogleIdentity;
  locale: string;
}): Promise<GoogleEntry> {
  const { admin, google } = params;
  const linked = await profileForGoogle(admin, google.sub);
  if (linked) return { kind: "open", profileId: linked, passwordRemoved: false };

  const { data: existing, error } = await admin.from("profiles").select("id, role").eq("email", google.email).maybeSingle();
  if (error) throw error;
  if (!existing) {
    return { kind: "open", profileId: await signUpWithGoogle(params), passwordRemoved: false };
  }
  if (!google.ownsEmail) return { kind: "ask_password" };

  // Anyone could have signed up as a client with this address, which was never checked. Its holder
  // is here now: whoever chose the old password must not keep a way in. Staff accounts are made by
  // the owner, so their password stays.
  const passwordRemoved = existing.role === "client";
  if (passwordRemoved) {
    // Also ends every open session of the account.
    const { error: passwordError } = await admin.auth.admin.updateUserById(existing.id, {
      password: randomBytes(32).toString("base64url"),
    });
    if (passwordError) throw passwordError;
  }
  const { error: linkError } = await link(admin, existing.id, google.sub);
  if (linkError) throw linkError;
  return { kind: "open", profileId: existing.id, passwordRemoved };
}

/** Links Google to the account that uses its address. The account's password proves it is theirs. */
export async function linkGoogle(params: {
  supabase: SupabaseClient;
  admin: SupabaseClient;
  google: Pick<GoogleIdentity, "sub" | "email">;
  password: string;
}): Promise<AuthResult> {
  const { supabase, admin, google } = params;
  const signedIn = await signInWithIdentifier({ supabase, admin, identifier: google.email, password: params.password });
  if (!signedIn.ok) return signedIn;

  const { data } = await supabase.auth.getUser();
  const { error } = data.user ? await link(admin, data.user.id, google.sub) : { error: new Error("no user") };
  if (!error) return { ok: true };
  console.error("Google account not linked:", error.message);
  await supabase.auth.signOut({ scope: "local" });
  return { ok: false, error: "unexpected" };
}

/** Creates a *client* account opened by Google, without a password or a phone number. */
async function signUpWithGoogle(params: {
  admin: SupabaseClient;
  shopSlug: string;
  google: GoogleIdentity;
  locale: string;
}): Promise<string> {
  const { admin, google } = params;
  const { data, error } = await admin.auth.admin.createUser({
    email: google.email,
    email_confirm: true,
    user_metadata: { shop_slug: params.shopSlug, full_name: google.name, locale: params.locale },
  });
  if (error) throw error;

  const { error: linkError } = await link(admin, data.user.id, google.sub);
  if (linkError) {
    // Without its link nobody could open this account: do not leave it holding the address.
    await admin.auth.admin.deleteUser(data.user.id);
    throw linkError;
  }
  return data.user.id;
}
