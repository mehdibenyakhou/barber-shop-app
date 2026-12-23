"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { locales } from "@/i18n/routing";
import { getCurrentProfile } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { FirebaseError, firebaseConfig, recaptchaSiteKey } from "./firebase";
import { confirmPhoneSms, sendPhoneSms, type PhoneError } from "./service";

const locale = z.enum(locales);

/** Asked for on the first tap only: no call to Google for people who do not want an SMS. */
export async function recaptchaKeyAction(): Promise<string | null> {
  const [profile, config] = [await getCurrentProfile(), firebaseConfig()];
  if (!profile || !config) return null;
  try {
    return await recaptchaSiteKey(config);
  } catch (error) {
    console.error("reCAPTCHA key not available:", error instanceof FirebaseError ? error.message : "unexpected answer");
    return null;
  }
}

export async function sendSmsAction(lang: string, recaptchaToken: string): Promise<{ error?: PhoneError }> {
  const parsed = z.object({ lang: locale, token: z.string().min(1).max(10_000) }).safeParse({ lang, token: recaptchaToken });
  const [profile, config] = [await getCurrentProfile(), firebaseConfig()];
  if (!parsed.success || !profile || !config) return { error: "unexpected" };
  const result = await sendPhoneSms({
    admin: createAdminClient(), config, profileId: profile.id, recaptchaToken: parsed.data.token, locale: parsed.data.lang,
  });
  return result.ok ? {} : { error: result.error };
}

export async function confirmSmsAction(lang: string, code: string): Promise<{ error?: PhoneError }> {
  const parsed = z.object({ lang: locale, code: z.string().max(40) }).safeParse({ lang, code });
  const [profile, config] = [await getCurrentProfile(), firebaseConfig()];
  if (!parsed.success || !profile || !config) return { error: "unexpected" };
  const result = await confirmPhoneSms({ admin: createAdminClient(), config, profileId: profile.id, code: parsed.data.code });
  if (!result.ok) return { error: result.error };
  // The page being shown now has the card and the visits.
  revalidatePath(`/${parsed.data.lang}`, "layout");
  return {};
}

const staffSchema = z.object({ locale, clientId: z.guid(), confirmed: z.enum(["true", "false"]) });

/** The staff confirm the number of a client's account, or undo it (the database checks the role). */
export async function confirmClientPhoneAction(formData: FormData): Promise<void> {
  const parsed = staffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { locale: lang, clientId } = parsed.data;
  const confirmed = parsed.data.confirmed === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_client_phone", { p_client_id: clientId, p_confirmed: confirmed });
  redirect(`/${lang}/staff/clients/${clientId}?${error ? "error=phone" : confirmed ? "done=phone" : "done=phoneUndone"}`);
}
