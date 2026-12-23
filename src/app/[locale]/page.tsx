import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { BarberPoleScene } from "@/components/home/barber-pole-scene";
import { serviceName } from "@/features/catalogue/schemas";
import { EMPTY_HOME, loadHomeData, pick, type HomeData } from "@/features/home/content";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatMoney } from "@/lib/money";

export default function HomePage() {
  // Owner texts and services come from a cached query; the defaults show meanwhile.
  return (
    <Suspense fallback={<HomeView data={EMPTY_HOME} />}>
      <LoadedHome />
    </Suspense>
  );
}

async function LoadedHome() {
  return <HomeView data={await loadHomeData()} />;
}

async function HomeView({ data }: { data: HomeData }) {
  const t = await getTranslations("Home");
  const locale = (await getLocale()) as Locale;
  const { content, services, currency } = data;
  const text = pick(content, locale);
  const features = text("features", [t("feature1"), t("feature2"), t("feature3")]);

  return (
    <>
      <main className="relative mx-3 mb-3 flex flex-1 flex-col overflow-hidden rounded-3xl bg-[#0c0b0a] text-[#f4efe6] md:flex-row md:items-center">
        {/* Warm spotlight behind the scene, also the fallback without WebGL. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_40%,rgba(201,162,90,0.28),transparent_60%)] rtl:bg-[radial-gradient(ellipse_at_30%_40%,rgba(201,162,90,0.28),transparent_60%)]"
        />
        <BarberPoleScene className="relative h-[46vh] min-h-72 w-full md:order-2 md:h-[min(78vh,720px)] md:w-1/2" />
        <div className="relative flex flex-col gap-5 p-6 pt-0 md:w-1/2 md:p-12 lg:p-16">
          <p className="text-xs font-medium uppercase tracking-[0.3em] text-[#c9a25a] rtl:tracking-normal">{text("eyebrow", t("eyebrow"))}</p>
          <h1 className="text-4xl font-semibold leading-tight md:text-6xl">{text("title", t("title"))}</h1>
          <p className="max-w-md text-lg text-[#f4efe6]/70">{text("subtitle", t("subtitle"))}</p>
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

      {services.length > 0 ? (
        <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-10" aria-labelledby="home-services">
          <div className="flex flex-col gap-1">
            <h2 id="home-services" className="text-2xl font-semibold">
              {t("servicesTitle")}
            </h2>
            <p className="text-sm text-neutral-600">{t("servicesSubtitle")}</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <li key={s.id} data-testid="home-service-card">
                <Link
                  href={`/book?service=${s.id}`}
                  className="group flex h-full flex-col gap-3 rounded-2xl border border-neutral-200 bg-surface p-5 transition hover:border-gold"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-lg font-medium">{serviceName(s, locale)}</span>
                    <span className="shrink-0 font-semibold text-gold">{formatMoney({ amount: s.priceAmount, currency }, locale)}</span>
                  </div>
                  <div className="mt-auto flex items-center justify-between text-sm text-neutral-600">
                    <span>{t("minutes", { count: s.durationMinutes })}</span>
                    <span className="text-gold group-hover:underline">{t("bookService")} <span aria-hidden className="inline-block rtl:rotate-180">→</span></span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="px-4 pb-6 text-center text-xs text-neutral-500">
        <Link href="/privacy" className="link">
          {t("privacy")}
        </Link>
      </footer>
    </>
  );
}
