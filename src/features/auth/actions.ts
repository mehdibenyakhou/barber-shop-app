"use server";

import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { routing, type Locale } from "@/i18n/routing";
import { signInSchema, signUpSchema } from "./schemas";
import { signInWithIdentifier, signUpClient, type AuthError } from "./service";

export type FormState = { error?: AuthError | "invalid_phone" | "invalid_email" | "password_too_short" | "invalid_form" };

function formLocale(formData: FormData): Locale {
  const value = formData.get("locale");
  return routing.locales.find((l) => l === value) ?? routing.defaultLocale;
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_form" };

  const result = await signInWithIdentifier({
    supabase: await createClient(),
    admin: createAdminClient(),
    identifier: parsed.data.identifier,
    password: parsed.data.password,
  });
  if (!result.ok) return { error: result.error };
  redirect(parsed.data.next ?? `/${parsed.data.locale}`);
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const code = parsed.error.issues[0]?.message;
    if (code === "invalid_phone" || code === "invalid_email" || code === "password_too_short") {
      return { error: code };
    }
    return { error: "invalid_form" };
  }

  const result = await signUpClient({
    supabase: await createClient(),
    admin: createAdminClient(),
    shopSlug: publicEnv().NEXT_PUBLIC_SHOP_SLUG,
    input: parsed.data,
  });
  if (!result.ok) return { error: result.error };
  redirect(parsed.data.next ?? `/${parsed.data.locale}`);
}

export async function signOutAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/${formLocale(formData)}`);
}
