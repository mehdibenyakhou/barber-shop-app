"use server";

import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "../actions";
import { googleLinkSchema, googleSignUpSchema } from "../schemas";
import { googleAuthConfig } from "./config";
import { clearGoogleCookie, readGoogleCookie } from "./cookies";
import { linkGoogle, openSession, signUpWithGoogle } from "./service";

async function pendingGoogle(locale: string) {
  const config = googleAuthConfig();
  const pending = config && (await readGoogleCookie(config, "pending"));
  if (!pending) redirect(`/${locale}/login?error=google_expired`);
  return pending;
}

/** First visit with Google: creates the client account with the phone number Google does not give. */
export async function googleSignUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = googleSignUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message === "invalid_phone" ? "invalid_phone" : "invalid_form" };
  }
  const { locale } = parsed.data;
  const google = await pendingGoogle(locale);
  const admin = createAdminClient();
  const result = await signUpWithGoogle({ admin, shopSlug: publicEnv().NEXT_PUBLIC_SHOP_SLUG, google, input: parsed.data });
  if (!result.ok) return { error: result.error };
  await clearGoogleCookie("pending");
  try {
    await openSession(await createClient(), admin, result.profileId);
  } catch (error) {
    // The account exists and is linked: the next try with Google opens it.
    console.error("Google sign-in failed:", error instanceof Error ? error.message : "unknown error");
    redirect(`/${locale}/login?error=google_failed`);
  }
  redirect(google.next ?? `/${locale}`);
}

/** Links Google to an account the person already has, once, with its password. */
export async function googleLinkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = googleLinkSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_form" };
  const { locale, identifier, password } = parsed.data;
  const google = await pendingGoogle(locale);
  const result = await linkGoogle({ supabase: await createClient(), admin: createAdminClient(), google, identifier, password });
  if (!result.ok) return { error: result.error };
  await clearGoogleCookie("pending");
  redirect(google.next ?? `/${locale}`);
}
