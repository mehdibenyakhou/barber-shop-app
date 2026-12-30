"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { routing, type Locale } from "@/i18n/routing";
import { giveBackAttempt, takeSignInAttempt, takeSignUpAttempt } from "./attempts";
import { looksLikeRobot } from "./human-check";
import { signInSchema, signUpSchema } from "./schemas";
import { signInWithIdentifier, signUpClient, type AuthError } from "./service";
import { visitorKey } from "./visitor";

export type FormState = { error?: AuthError | "password_too_short" | "invalid_form" };

function formLocale(formData: FormData): Locale {
  const value = formData.get("locale");
  return routing.locales.find((l) => l === value) ?? routing.defaultLocale;
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_form" };

  const admin = createAdminClient();
  const attempt = await takeSignInAttempt(admin, visitorKey(await headers()), parsed.data.identifier);
  if (!attempt.allowed) return { error: "too_many_attempts" };
  const result = await signInWithIdentifier({
    supabase: await createClient(),
    admin,
    identifier: parsed.data.identifier,
    password: parsed.data.password,
  });
  if (!result.ok) return { error: result.error };
  await giveBackAttempt(admin, attempt);
  redirect(parsed.data.next ?? `/${parsed.data.locale}`);
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const code = parsed.error.issues[0]?.message;
    if (code === "invalid_identifier" || code === "password_too_short") {
      return { error: code };
    }
    return { error: "invalid_form" };
  }

  const admin = createAdminClient();
  const attempt = await takeSignUpAttempt(admin, visitorKey(await headers()));
  if (!attempt.allowed) return { error: "too_many_sign_ups" };
  if (await looksLikeRobot()) return { error: "robot" };
  const result = await signUpClient({
    supabase: await createClient(),
    admin,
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
