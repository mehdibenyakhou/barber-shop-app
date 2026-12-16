import { createClient } from "@supabase/supabase-js";
import { locales, type Locale } from "@/i18n/routing";
import { publicEnv } from "@/lib/env";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/**
 * The shop's default language (owner setting), used only when a visitor opens a URL
 * without a language (usually "/"), so one small query is fine. French if unreachable.
 */
export async function shopDefaultLocale(): Promise<Locale> {
  try {
    const env = publicEnv();
    const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await supabase.from("shops").select("default_locale").eq("slug", env.NEXT_PUBLIC_SHOP_SLUG).maybeSingle();
    return isLocale(data?.default_locale) ? data.default_locale : "fr";
  } catch {
    return "fr";
  }
}
