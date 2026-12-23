import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import type { Locale } from "@/i18n/routing";
import { publicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";
import { photoSlotSchema, photoUrl, type SitePhotos } from "./photo-slots";
import { openingHours, type DayHours } from "./hours";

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

/** Only https links: they are shown to every visitor. */
const link = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(300)]);

export const SOCIAL_NETWORKS = ["instagram", "facebook", "tiktok"] as const;
export const NETWORK_NAMES = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" } as const;

/** How to reach the shop. Empty fields are simply not shown. */
export const contactSchema = z.object({
  address: text(160).optional(),
  phone: z.string().trim().regex(/^$|^\+?[0-9 ().-]{6,24}$/).optional(),
  maps: link.optional(),
  instagram: link.optional(),
  facebook: link.optional(),
  tiktok: link.optional(),
});
export type ShopContact = z.infer<typeof contactSchema>;

/** What the owner says about a barber: a specialty per language and the year they started. */
export const barberProfileSchema = z.object({
  fr: text(80).optional(),
  ar: text(80).optional(),
  en: text(80).optional(),
  since: z.number().int().min(1950).max(2100).optional(),
});

/** Real client reviews, typed in by the owner. The section stays hidden while there are none. */
export const reviewSchema = z.object({
  name: text(60).min(1),
  text: text(320).min(1),
  rating: z.number().int().min(1).max(5).optional(),
});
export type Review = z.infer<typeof reviewSchema>;
export const MAX_REVIEWS = 6;

export const homeContentSchema = z
  .object({
    fr: homeTextsSchema,
    ar: homeTextsSchema,
    en: homeTextsSchema,
    contact: contactSchema,
    barbers: z.record(z.guid(), barberProfileSchema),
    reviews: z.array(reviewSchema).max(MAX_REVIEWS),
  })
  .partial();
export type HomeContent = z.infer<typeof homeContentSchema>;

export type HomeService = {
  id: string;
  name_fr: string;
  name_ar: string;
  name_en: string;
  durationMinutes: number;
  priceAmount: number;
};

export type HomeBarber = {
  id: string;
  name: string;
  /** Per language, only when the owner filled it in. */
  specialty: Partial<Record<Locale, string>>;
  years: number | null;
};

export type HomeData = {
  shopName: string | null;
  currency: string;
  content: HomeContent;
  services: HomeService[];
  barbers: HomeBarber[];
  hours: DayHours[];
  /** The owner's pictures; places without one keep the built-in picture. */
  photos: SitePhotos;
};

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

export const EMPTY_HOME: HomeData = { shopName: null, currency: "DZD", content: {}, services: [], barbers: [], hours: [], photos: {} };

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
  const [services, barbers, hours, photos] = await Promise.all([
    supabase
      .from("services")
      .select("id, name_fr, name_ar, name_en, duration_minutes, price_amount")
      .eq("shop_id", shop.id)
      .eq("active", true)
      .eq("show_on_home", true)
      .order("sort_order")
      .order("created_at"),
    supabase.from("barbers").select("id, display_name").eq("shop_id", shop.id).eq("active", true).order("sort_order").order("created_at"),
    supabase.from("working_hours").select("barber_id, weekday, start_minute, end_minute").eq("shop_id", shop.id),
    supabase.from("site_photos").select("slot, path").eq("shop_id", shop.id),
  ]);
  const failed = services.error ?? barbers.error ?? hours.error;
  if (failed) throw failed;
  // The page is still useful with the built-in pictures.
  if (photos.error) console.error("site photos not loaded", photos.error.code);
  const parsed = homeContentSchema.safeParse(shop.home_content);
  const content = parsed.success ? parsed.data : {};
  const active = new Set((barbers.data ?? []).map((b) => b.id));
  const thisYear = new Date().getFullYear();
  return {
    shopName: shop.name,
    currency: shop.currency,
    content,
    services: (services.data ?? []).map((s) => ({
      id: s.id,
      name_fr: s.name_fr,
      name_ar: s.name_ar,
      name_en: s.name_en,
      durationMinutes: s.duration_minutes,
      priceAmount: s.price_amount,
    })),
    barbers: (barbers.data ?? []).map((b) => {
      const { since, ...specialty } = content.barbers?.[b.id] ?? {};
      return { id: b.id, name: b.display_name, specialty, years: since && since < thisYear ? thisYear - since : null };
    }),
    hours: openingHours(
      (hours.data ?? []).filter((h) => active.has(h.barber_id)).map((h) => ({ weekday: h.weekday, start: h.start_minute, end: h.end_minute })),
    ),
    photos: toSitePhotos(photos.data ?? [], env.NEXT_PUBLIC_SUPABASE_URL),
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

export function toSitePhotos(rows: { slot: string; path: string }[], supabaseUrl: string): SitePhotos {
  const photos: SitePhotos = {};
  for (const row of rows) {
    const slot = photoSlotSchema.safeParse(row.slot);
    if (slot.success) photos[slot.data] = photoUrl(supabaseUrl, row.path);
  }
  return photos;
}
