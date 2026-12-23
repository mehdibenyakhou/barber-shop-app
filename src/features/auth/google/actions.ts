"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "../actions";
import { googleLinkSchema, googlePasswordSchema } from "../schemas";
import { googleAuthConfig } from "./config";
import { clearGoogleCookie, readGoogleCookie } from "./cookies";
import { linkGoogle, profileForGoogle } from "./service";

async function pendingGoogle(locale: string, step: "link" | "password") {
  const config = googleAuthConfig();
  const pending = config && (await readGoogleCookie(config, "pending"));
  if (pending?.step !== step) redirect(`/${locale}/login?error=google_expired`);
  return pending;
}

/** Links Google to an account the person already has, once, with its password. */
export async function googleLinkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = googleLinkSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_form" };
  const { locale, password } = parsed.data;
  const google = await pendingGoogle(locale, "link");
  const result = await linkGoogle({ supabase: await createClient(), admin: createAdminClient(), google, password });
  if (!result.ok) return { error: result.error };
  await clearGoogleCookie("pending");
  redirect(google.next ?? `/${locale}`);
}

/** A new password, right after Google replaced the old one. Only for the account Google just opened. */
export async function googlePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = googlePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message === "password_too_short" ? "password_too_short" : "invalid_form" };
  }
  const { locale, password } = parsed.data;
  const google = await pendingGoogle(locale, "password");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || data.user.id !== (await profileForGoogle(createAdminClient(), google.sub))) {
    return { error: "forbidden" };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "unexpected" };
  await clearGoogleCookie("pending");
  redirect(google.next ?? `/${locale}`);
}
