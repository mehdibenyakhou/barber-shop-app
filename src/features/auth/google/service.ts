import type { SupabaseClient } from "@supabase/supabase-js";
import { phoneAuthEmail } from "@/lib/auth/identifier";
import { signInWithIdentifier, type AuthError, type AuthResult } from "../service";
import type { GoogleIdentity } from "./oauth";

/** Profile opened by this Google account, or null when it was never linked. */
export async function profileForGoogle(admin: SupabaseClient, sub: string): Promise<string | null> {
  const { data, error } = await admin.from("google_accounts").select("profile_id").eq("google_sub", sub).maybeSingle();
  if (error) throw error;
  return data?.profile_id ?? null;
}

/** An existing account that says it uses this address. Only a hint: nobody has verified it. */
export async function accountUsesEmail(admin: SupabaseClient, email: string): Promise<boolean> {
  const { data, error } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (error) throw error;
  return data !== null;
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

/** Links Google to an existing account. The account's password proves it is theirs. */
export async function linkGoogle(params: {
  supabase: SupabaseClient;
  admin: SupabaseClient;
  google: GoogleIdentity;
  identifier: string;
  password: string;
}): Promise<AuthResult> {
  const { supabase, admin, google } = params;
  const signedIn = await signInWithIdentifier({ supabase, admin, identifier: params.identifier, password: params.password });
  if (!signedIn.ok) return signedIn;

  const { data } = await supabase.auth.getUser();
  const { error } = data.user
    ? await admin.from("google_accounts").upsert({ profile_id: data.user.id, google_sub: google.sub }, { onConflict: "profile_id" })
    : { error: new Error("no user") };
  if (!error) return { ok: true };
  console.error("Google account not linked:", error.message);
  await supabase.auth.signOut({ scope: "local" });
  return { ok: false, error: "unexpected" };
}

/** Creates a *client* account opened by Google, without a password. Staff accounts are only ever linked. */
export async function signUpWithGoogle(params: {
  admin: SupabaseClient;
  shopSlug: string;
  google: GoogleIdentity;
  input: { fullName: string; phone: string; locale: string };
}): Promise<{ ok: true; profileId: string } | { ok: false; error: AuthError }> {
  const { admin, google, input } = params;
  const { data: phoneOwner, error: phoneError } = await admin.rpc("auth_email_for_phone", { p_phone: input.phone });
  if (phoneError) throw phoneError;
  if (phoneOwner) return { ok: false, error: "phone_taken" };

  const create = (email: string) =>
    admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { shop_slug: params.shopSlug, full_name: input.fullName, phone: input.phone, locale: input.locale },
    });
  let { data, error } = await create(google.email);
  // Someone else signed up with this unverified address: that must not lock its real owner out.
  if (error?.code === "email_exists") ({ data, error } = await create(phoneAuthEmail(input.phone)));
  if (error || !data.user) return { ok: false, error: "unexpected" };

  const { error: linkError } = await admin
    .from("google_accounts")
    .insert({ profile_id: data.user.id, google_sub: google.sub });
  if (linkError) {
    // Without its link nobody could open this account: do not leave it holding the phone number.
    console.error("Google account not linked:", linkError.message);
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, error: "unexpected" };
  }
  return { ok: true, profileId: data.user.id };
}
