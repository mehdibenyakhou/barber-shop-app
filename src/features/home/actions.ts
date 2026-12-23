"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { HOME_TAG, homeContentSchema, MAX_REVIEWS, SOCIAL_NETWORKS, type HomeContent } from "./content";

const locales = ["fr", "ar", "en"] as const;
const locale = z.enum(locales);
/** Same bounds as in the settings. */
const shopName = z.string().trim().min(1).max(120);

/** Saves the texts, contact details, barber profiles and reviews of the home page (owner only, also checked by the database). */
export async function saveHomeContentAction(formData: FormData): Promise<void> {
  const lang = locale.safeParse(formData.get("locale")).data ?? "fr";
  const profile = await getCurrentProfile();
  if (profile?.role !== "owner") redirect(`/${lang}/login`);

  const raw: Record<string, unknown> = {};
  for (const l of locales) {
    const field = (name: string) => String(formData.get(`${l}.${name}`) ?? "");
    raw[l] = {
      eyebrow: field("eyebrow"),
      title: field("title"),
      subtitle: field("subtitle"),
      features: [0, 1, 2, 3].map((i) => field(`feature${i}`)).map((f) => f.trim()).filter(Boolean),
    };
  }
  const value = (name: string) => String(formData.get(name) ?? "").trim();
  const number = (name: string) => (value(name) ? Number(value(name)) : undefined);
  raw.contact = Object.fromEntries(["address", "phone", "maps", ...SOCIAL_NETWORKS].map((k) => [k, value(`contact.${k}`)]));
  raw.barbers = Object.fromEntries(
    formData.getAll("barberId").map((id) => [
      String(id),
      { ...Object.fromEntries(locales.map((l) => [l, value(`barber.${id}.${l}`)])), since: number(`barber.${id}.since`) },
    ]),
  );
  raw.reviews = Array.from({ length: MAX_REVIEWS }, (_, i) => ({
    name: value(`review.${i}.name`),
    text: value(`review.${i}.text`),
    rating: number(`review.${i}.rating`),
  })).filter((r) => r.name || r.text);
  const parsed = homeContentSchema.safeParse(raw);
  const name = shopName.safeParse(formData.get("shopName"));
  if (!parsed.success || !name.success) redirect(`/${lang}/owner/home?error=form`);
  // Drop empty values so the translations show for them.
  const content: HomeContent = {};
  for (const l of locales) {
    const t = parsed.data[l];
    if (!t) continue;
    content[l] = Object.fromEntries(
      Object.entries(t).filter(([, v]) => (Array.isArray(v) ? v.length > 0 : Boolean(v))),
    );
  }

  content.contact = filled(parsed.data.contact ?? {});
  content.barbers = Object.fromEntries(Object.entries(parsed.data.barbers ?? {}).map(([id, b]) => [id, filled(b)]));
  content.reviews = parsed.data.reviews;

  const supabase = await createClient();
  const { error } = await supabase.from("shops").update({ name: name.data, home_content: content }).eq("id", profile!.shopId);
  if (error) redirect(`/${lang}/owner/home?error=save`);
  updateTag(HOME_TAG);
  revalidatePath("/", "layout"); // the shop name is on every page
  redirect(`/${lang}/owner/home?done=saved`);
}

/** Without the empty fields. */
function filled<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== "" && v !== undefined)) as Partial<T>;
}

const toggleSchema = z.object({ locale, id: z.guid(), show: z.enum(["true", "false"]) });

/** Shows or hides an active service on the home page. */
export async function toggleHomeServiceAction(formData: FormData): Promise<void> {
  const parsed = toggleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const profile = await getCurrentProfile();
  if (profile?.role !== "owner") redirect(`/${parsed.data.locale}/login`);
  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({ show_on_home: parsed.data.show === "true" })
    .eq("id", parsed.data.id);
  updateTag(HOME_TAG);
  redirect(`/${parsed.data.locale}/owner/home?${error ? "error=save" : "done=services"}`);
}
