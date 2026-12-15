import { getTranslations } from "next-intl/server";
import { BarberPoleScene } from "@/components/home/barber-pole-scene";
import { Link } from "@/i18n/navigation";

export default async function HomePage() {
  const t = await getTranslations("Home");
  const features = [t("feature1"), t("feature2"), t("feature3")];

  return (
    <main className="relative mx-3 mb-3 flex flex-1 flex-col overflow-hidden rounded-3xl bg-[#0c0b0a] text-[#f4efe6] md:flex-row md:items-center">
      {/* Warm spotlight behind the scene, also the fallback without WebGL. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_40%,rgba(201,162,90,0.28),transparent_60%)] rtl:bg-[radial-gradient(ellipse_at_30%_40%,rgba(201,162,90,0.28),transparent_60%)]"
      />
      <BarberPoleScene className="relative h-[46vh] min-h-72 w-full md:order-2 md:h-[min(78vh,720px)] md:w-1/2" />
      <div className="relative flex flex-col gap-5 p-6 pt-0 md:w-1/2 md:p-12 lg:p-16">
        <p className="text-xs font-medium uppercase tracking-[0.3em] text-[#c9a25a] rtl:tracking-normal">{t("eyebrow")}</p>
        <h1 className="text-4xl font-semibold leading-tight md:text-6xl">{t("title")}</h1>
        <p className="max-w-md text-lg text-[#f4efe6]/70">{t("subtitle")}</p>
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/book"
            className="rounded-full bg-[#c9a25a] px-7 py-3 font-medium text-[#0c0b0a] shadow-[0_0_40px_rgba(201,162,90,0.35)] transition hover:bg-[#e0bd78]"
          >
            {t("bookCta")}
          </Link>
        </div>
        <ul className="mt-2 flex flex-wrap gap-2 text-sm">
          {features.map((f) => (
            <li key={f} className="rounded-full border border-[#f4efe6]/15 px-3 py-1 text-[#f4efe6]/80">
              {f}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
