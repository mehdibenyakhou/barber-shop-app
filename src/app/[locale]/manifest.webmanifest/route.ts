import type { MetadataRoute } from "next";
import { getTranslations } from "next-intl/server";
import { loadHomeData } from "@/features/home/content";
import { textDirection } from "@/i18n/routing";
import { isLocale } from "@/lib/shop-locale";

/** What the phone needs to put the shop on its home screen: name, icon, first page. One per language. */
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/manifest.webmanifest">) {
  const { locale } = await params;
  if (!isLocale(locale)) return new Response(null, { status: 404 });
  const t = await getTranslations({ locale, namespace: "Metadata" });
  const name = (await loadHomeData()).shopName ?? t("title");
  const manifest: MetadataRoute.Manifest = {
    id: "/", // the same app in every language
    name,
    short_name: name,
    description: t("description"),
    lang: locale,
    dir: textDirection(locale),
    start_url: `/${locale}`,
    scope: "/",
    display: "standalone",
    background_color: "#0c0b0a",
    theme_color: "#0c0b0a",
    icons: (["any", "maskable"] as const).flatMap((purpose) =>
      [192, 512].map((size) => ({ src: `/icons/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png", purpose })),
    ),
  };
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json" } });
}
