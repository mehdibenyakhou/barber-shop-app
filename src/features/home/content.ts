import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import type { Locale } from "@/i18n/routing";
import { publicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

export const HOME_TAG = "home";

const text = (max: number) => z.string().trim().max(max);

/** Owner-edited texts of one language. Empty fields fall back to the built-in translations. */
export const homeTextsSchema = z.object({
  eyebrow: text(60).optional(),
  title: text(80).optional(),
  subtitle: text(200).optional(),
  features: z.array(text(40)).max(6).optional(),
});
export type HomeTexts = z.infer<typeof homeTextsSchema>;

export const homeContentSchema = z.object({ fr: homeTextsSchema, ar: homeTextsSchema, en: homeTextsSchema }).partial();
export type HomeContent = z.infer<typeof homeContentSchema>;

export type HomeService = {
  id: string;
  name_fr: string;
  name_ar: string;
  name_en: string;
  durationMinutes: number;
  priceAmount: number;
};

export type HomeData = { shopName: string | null; currency: string; content: HomeContent; services: HomeService[] };

/**
 * Public data of the home page, cached and refreshed when the owner saves
 * (updateTag(HOME_TAG)). No cookies: the same page for every visitor.
 */
export async function loadHomeData(): Promise<HomeData> {
  "use cache";
  cacheTag(HOME_TAG);
  try {
    const data = await fetchHomeData();
    cacheLife("hours");
    return data;
  } catch {
    // Database unreachable (or no configuration, as in the CI build): defaults now, retry soon.
    cacheLife("seconds");
    return EMPTY_HOME;
  }
}

export const EMPTY_HOME: HomeData = { shopName: null, currency: "DZD", content: {}, services: [] };

async function fetchHomeData(): Promise<HomeData> {
  const env = publicEnv();
  const supabase = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: shop, error } = await supabase
    .from("shops")
    .select("id, name, currency, home_content")
    .eq("slug", env.NEXT_PUBLIC_SHOP_SLUG)
    .maybeSingle();
  if (error) throw error;
  if (!shop) return EMPTY_HOME;
  const { data: services, error: servicesError } = await supabase
    .from("services")
    .select("id, name_fr, name_ar, name_en, duration_minutes, price_amount")
    .eq("shop_id", shop.id)
    .eq("active", true)
    .eq("show_on_home", true)
    .order("sort_order")
    .order("created_at");
  if (servicesError) throw servicesError;
  const content = homeContentSchema.safeParse(shop.home_content);
  return {
    shopName: shop.name,
    currency: shop.currency,
    content: content.success ? content.data : {},
    services: (services ?? []).map((s) => ({
      id: s.id,
      name_fr: s.name_fr,
      name_ar: s.name_ar,
      name_en: s.name_en,
      durationMinutes: s.duration_minutes,
      priceAmount: s.price_amount,
    })),
  };
}

/** Owner text when set, otherwise the translation. */
export function pick(content: HomeContent, locale: Locale) {
  const texts = content[locale] ?? {};
  return <K extends keyof HomeTexts>(key: K, fallback: NonNullable<HomeTexts[K]>): NonNullable<HomeTexts[K]> => {
    const value = texts[key];
    if (Array.isArray(value)) return (value.filter(Boolean).length ? value.filter(Boolean) : fallback) as NonNullable<HomeTexts[K]>;
    return (value ? value : fallback) as NonNullable<HomeTexts[K]>;
  };
}
