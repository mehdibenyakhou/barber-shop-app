import { getLocale, getTranslations } from "next-intl/server";
import { BarberPortrait } from "@/components/home/barber-portrait";
import { Photo } from "@/components/ui/photo";
import { serviceKind } from "@/features/catalogue/presentation";
import { serviceName } from "@/features/catalogue/schemas";
import { PhotoEditor } from "@/features/home/components/photo-editor";
import { toSitePhotos } from "@/features/home/content";
import { GALLERY_SLOTS } from "@/features/home/photo-slots";
import { defaultPhotos, servicePhotos } from "@/features/home/photos";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentProfile } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const SIZES = "(min-width: 1024px) 20rem, 50vw";
/** Frames close to those of the site, so the owner sees how each picture is cropped. */
const MAIN = [
  { slot: "hero", frame: "aspect-video" },
  { slot: "why", frame: "aspect-4/3" },
  { slot: "closing", frame: "aspect-video" },
  { slot: "login", frame: "aspect-4/5" },
] as const;
const GALLERY_FRAMES = ["aspect-4/3", "aspect-3/5", "aspect-4/3", "aspect-4/3", "aspect-4/3", "aspect-21/9"];

export default async function OwnerPhotosPage() {
  const t = await getTranslations("Owner.photos");
  const locale = (await getLocale()) as Locale;
  const profile = (await getCurrentProfile())!; // the layout lets the owner only
  const supabase = await createClient();
  const [rows, { data: services }, { data: barbers }] = await Promise.all([
    supabase.from("site_photos").select("slot, path").eq("shop_id", profile.shopId),
    supabase
      .from("services")
      .select("id, name_fr, name_ar, name_en")
      .eq("shop_id", profile.shopId)
      .eq("active", true)
      .order("sort_order")
      .order("created_at"),
    supabase.from("barbers").select("id, display_name").eq("shop_id", profile.shopId).eq("active", true).order("sort_order").order("created_at"),
  ]);
  const photos = toSitePhotos(rows.data ?? [], publicEnv().NEXT_PUBLIC_SUPABASE_URL);

  return (
    <main className="flex flex-col gap-10">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="page-title">{t("title")}</h1>
          <Link href="/" className="link text-sm">
            {t("view")}
          </Link>
        </div>
        <p className="max-w-2xl text-neutral-600">{t("intro")}</p>
      </div>

      <Group title={t("main")}>
        {MAIN.map(({ slot, frame }) => (
          <PhotoEditor key={slot} slot={slot} label={t(slot)} own={Boolean(photos[slot])} resetLabel={t("reset")}>
            <Photo src={photos[slot] ?? defaultPhotos[slot]} alt="" sizes={SIZES} className={`${frame} rounded-xl`} />
          </PhotoEditor>
        ))}
      </Group>

      <Group title={t("barbers")}>
        {(barbers ?? []).map((b) => {
          const src = photos[`barber-${b.id}`];
          return (
            <PhotoEditor key={b.id} slot={`barber-${b.id}`} label={b.display_name} own={Boolean(src)} resetLabel={t("remove")}>
              <BarberPortrait src={src} name={b.display_name} sizes={SIZES} className="aspect-4/5 rounded-xl" />
            </PhotoEditor>
          );
        })}
      </Group>

      <Group title={t("services")}>
        {(services ?? []).map((s) => {
          const src = photos[`service-${s.id}`];
          return (
            <PhotoEditor key={s.id} slot={`service-${s.id}`} label={serviceName(s, locale)} own={Boolean(src)} resetLabel={t("reset")}>
              <Photo src={src ?? servicePhotos[serviceKind(s)]} alt="" sizes={SIZES} className="aspect-4/3 rounded-xl" />
            </PhotoEditor>
          );
        })}
      </Group>

      <Group title={t("gallery")}>
        {GALLERY_SLOTS.map((slot, i) => (
          <PhotoEditor key={slot} slot={slot} label={t("galleryItem", { n: i + 1 })} own={Boolean(photos[slot])} resetLabel={t("reset")}>
            <Photo src={photos[slot] ?? defaultPhotos[slot]} alt="" sizes={SIZES} className={`${GALLERY_FRAMES[i]} rounded-xl`} />
          </PhotoEditor>
        ))}
      </Group>
    </main>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-5 border-t border-line pt-6">
      <h2 className="section-title">{title}</h2>
      <div className="grid grid-cols-2 items-start gap-x-4 gap-y-8 lg:grid-cols-3 lg:gap-x-6">{children}</div>
    </section>
  );
}
