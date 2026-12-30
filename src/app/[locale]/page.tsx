import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BarberPortrait } from "@/components/home/barber-portrait";
import { Photo } from "@/components/ui/photo";
import { serviceKind } from "@/features/catalogue/presentation";
import { serviceName } from "@/features/catalogue/schemas";
import { EMPTY_HOME, loadHomeData, pick, type HomeBarber, type HomeData, type HomeService, type Review } from "@/features/home/content";
import { GALLERY_SLOTS, type SitePhotos } from "@/features/home/photo-slots";
import { defaultPhotos, servicePhotos } from "@/features/home/photos";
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
  return (
    <main>
      <Hero data={data} />
      {data.services.length ? <Services services={data.services} currency={data.currency} photos={data.photos} /> : null}
      {data.barbers.length ? <Barbers barbers={data.barbers} photos={data.photos} /> : null}
      <Gallery photos={data.photos} />
      {data.content.reviews?.length ? <Reviews reviews={data.content.reviews} /> : null}
      <WhyUs photos={data.photos} />
      <Closing photos={data.photos} />
    </main>
  );
}

async function Hero({ data }: { data: HomeData }) {
  const t = await getTranslations("Home");
  const text = pick(data.content, (await getLocale()) as Locale);
  const own = data.photos.hero;
  const features = text("features", [t("feature1"), t("feature2"), t("feature3")]);
  return (
    <section className="relative -mt-(--header-h) flex min-h-[max(38rem,100svh)] flex-col justify-end overflow-hidden" data-testid="hero">
      <div className="hero-cut absolute inset-x-0 top-0 h-[48%] sm:h-full">
        <Image
          src={own ?? defaultPhotos.hero}
          alt=""
          fill
          preload
          fetchPriority="high"
          sizes="100vw"
          placeholder={own ? "empty" : "blur"}
          // The built-in picture leaves its dark side to the words, so it is mirrored in Arabic.
          className={`object-cover saturate-90 ${own ? "" : "object-[88%_50%] rtl:-scale-x-100"}`}
        />
        {/* Shade where the words sit and under the header, so they read on any photograph. */}
        <div aria-hidden className="absolute inset-0 hidden bg-[linear-gradient(to_right,rgb(9_9_9/0.72)_10%,transparent_62%)] sm:block rtl:-scale-x-100" />
        <div aria-hidden className="absolute inset-0 -bottom-px bg-[linear-gradient(to_top,#090909_2%,rgb(9_9_9/0.6)_30%,transparent_62%)] sm:bg-[linear-gradient(to_top,#090909_2%,rgb(9_9_9/0.68)_36%,transparent_66%),linear-gradient(to_bottom,rgb(9_9_9/0.7),transparent_22%)]" />
      </div>
      <div className="wrap relative pt-40 pb-12 lg:pb-16">
        <p className="hero-line mb-5 text-gold-light [--delay:500ms]">{text("eyebrow", t("eyebrow"))}</p>
        <h1 className="display hero-line text-hero whitespace-pre-line [--delay:600ms]">{text("title", t("title"))}</h1>
        <div className="hero-line mt-8 flex flex-col gap-8 [--delay:800ms] lg:mt-10 lg:flex-row lg:items-end lg:justify-between">
          <p className="max-w-md text-lg text-neutral-800">{text("subtitle", t("subtitle"))}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/book" className="btn btn-primary btn-lg">
              {t("bookCta")}
            </Link>
            <Link href={{ pathname: "/", hash: "services" }} className="btn btn-secondary btn-lg">
              {t("exploreCta")}
            </Link>
          </div>
        </div>
        <ul className="hero-line mt-10 flex flex-wrap gap-x-10 gap-y-2 border-t border-line-strong pt-5 text-sm text-neutral-700 [--delay:950ms]">
          {features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function SectionHead({ id, title, text }: { id: string; title: string; text?: string }) {
  return (
    <div className="reveal mb-10 flex flex-col gap-4 lg:mb-14 lg:flex-row lg:items-end lg:justify-between">
      <h2 id={id} className="display max-w-3xl text-title">
        {title}
      </h2>
      {text ? <p className="max-w-sm text-neutral-600">{text}</p> : null}
    </div>
  );
}

/** Wide cards that keep the rows of three full, whatever the number of services. */
function wideCard(index: number, count: number): boolean {
  if (count % 3 === 2) return index === 0;
  return count % 3 === 1 && (index === 0 || index === 3);
}

async function Services({ services, currency, photos }: { services: HomeService[]; currency: string; photos: SitePhotos }) {
  const t = await getTranslations("Home");
  const tServices = await getTranslations("Services");
  const locale = (await getLocale()) as Locale;
  return (
    <section id="services" className="wrap py-(--section)" aria-labelledby="home-services">
      <SectionHead id="home-services" title={t("servicesTitle")} text={t("servicesSubtitle")} />
      <ul className="grid grid-cols-1 gap-x-6 border-t border-line sm:grid-cols-2 sm:gap-y-12 sm:border-0 lg:grid-cols-3">
        {services.map((s, i) => {
          const kind = serviceKind(s);
          const wide = wideCard(i, services.length);
          return (
            <li key={s.id} data-testid="home-service-card" className={`reveal ${wide ? "lg:col-span-2" : ""}`}>
              <Link href={`/book?service=${s.id}`} className="group flex items-center gap-4 border-b border-line py-4 sm:h-full sm:flex-col sm:items-stretch sm:gap-0 sm:border-0 sm:py-0">
                <Photo
                  src={photos[`service-${s.id}`] ?? servicePhotos[kind]}
                  alt=""
                  sizes={wide ? "(min-width: 1024px) 66vw, (min-width: 640px) 50vw, 5rem" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 5rem"}
                  className="size-20 shrink-0 rounded-xl sm:h-72 sm:w-auto lg:h-96"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5 sm:mt-5 sm:gap-0">
                  <span className="flex items-baseline justify-between gap-4">
                    <span className="section-title min-w-0 text-xl wrap-anywhere sm:text-2xl">{serviceName(s, locale)}</span>
                    <span className="shrink-0 text-lg text-gold tabular-nums">{formatMoney({ amount: s.priceAmount, currency }, locale)}</span>
                  </span>
                  <span className="mt-2 mb-5 hidden max-w-md text-neutral-600 sm:block">{tServices(kind)}</span>
                  <span className="mt-auto flex items-center justify-between gap-4 sm:border-t sm:border-line sm:pt-4">
                    <span className="text-sm text-neutral-600">{t("minutes", { count: s.durationMinutes })}</span>
                    {/* The whole row is the link: a phone needs the word, not a second button. */}
                    <span className="link text-sm sm:hidden">{t("bookService")}</span>
                    <span className="btn btn-secondary btn-sm hidden sm:inline-flex group-hover:border-gold group-hover:bg-left group-hover:text-ink">{t("bookService")}</span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function Barbers({ barbers, photos }: { barbers: HomeBarber[]; photos: SitePhotos }) {
  const t = await getTranslations("Home");
  const locale = (await getLocale()) as Locale;
  // Tall frames are for portraits: initials alone get a short one.
  const frame = barbers.some((b) => photos[`barber-${b.id}`]) ? "aspect-4/5" : "aspect-4/3 lg:aspect-2/1";
  return (
    <section id="barbers" className="border-y border-line bg-surface" aria-labelledby="home-barbers">
      <div className="wrap py-(--section)">
        <SectionHead id="home-barbers" title={t("barbersTitle")} text={t("barbersSubtitle")} />
        <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-6 lg:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
          {barbers.map((b) => (
            <li key={b.id} className="reveal group flex max-w-xl min-w-0 flex-col" data-testid="home-barber-card">
              <BarberPortrait src={photos[`barber-${b.id}`]} name={b.name} sizes="(min-width: 1024px) 33vw, 50vw" className={`${frame} rounded-xl`} />
              <h3 className="section-title mt-5 wrap-anywhere">
                <bdi>{b.name}</bdi>
              </h3>
              <p className="mt-1 text-neutral-600">{b.specialty[locale] ?? t("barberRole")}</p>
              {b.years ? <p className="text-sm text-neutral-600">{t("years", { count: b.years })}</p> : null}
              <Link href={`/book?barber=${b.id}`} className="btn btn-secondary mt-5 w-full px-2 text-center whitespace-normal wrap-anywhere sm:w-auto sm:self-start sm:px-5">
                {t("bookWith", { name: b.name })}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The six pictures, in the order of GALLERY_SLOTS. The key names what the built-in one shows. */
const GALLERY = [
  { key: "interior", className: "col-span-2 row-span-2" },
  { key: "fade", className: "row-span-2" },
  { key: "tools", className: "" },
  { key: "beard", className: "" },
  { key: "shave", className: "" },
  { key: "cut", className: "lg:col-span-3" },
] as const;

async function Gallery({ photos }: { photos: SitePhotos }) {
  const t = await getTranslations("Home");
  return (
    <section id="gallery" className="py-(--section)" aria-labelledby="home-gallery">
      <div className="wrap">
        <SectionHead id="home-gallery" title={t("galleryTitle")} />
      </div>
      <ul className="grid auto-rows-[11rem] grid-cols-2 gap-2 px-2 sm:auto-rows-[15rem] lg:auto-rows-[19rem] lg:grid-cols-4">
        {GALLERY.map(({ key, className }, i) => (
          <li key={key} className={className}>
            <Photo
              src={photos[GALLERY_SLOTS[i]!] ?? defaultPhotos[GALLERY_SLOTS[i]!]}
              alt={photos[GALLERY_SLOTS[i]!] ? t("galleryOwn", { n: i + 1 }) : t(`gallery.${key}`)}
              sizes={className.includes("col-span") ? "(min-width: 1024px) 60vw, 100vw" : "(min-width: 1024px) 25vw, 50vw"}
              className="h-full"
            />
          </li>
        ))}
      </ul>
      {/* Said for as long as one of them is not a picture of the shop. */}
      {GALLERY_SLOTS.every((slot) => photos[slot]) ? null : <p className="wrap mt-4 text-sm text-neutral-500">{t("photoNote")}</p>}
    </section>
  );
}

async function Reviews({ reviews }: { reviews: Review[] }) {
  const t = await getTranslations("Home");
  return (
    <section id="reviews" className="wrap pb-(--section)" aria-labelledby="home-reviews">
      <SectionHead id="home-reviews" title={t("reviewsTitle")} />
      <ul className="grid gap-x-12 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
        {reviews.map((r, i) => (
          <li key={i} className="reveal" data-testid="home-review">
            <figure className="flex h-full flex-col gap-5 border-t border-line-strong pt-6" dir="auto">
              {r.rating ? (
                <p className="flex gap-1 text-gold" role="img" aria-label={t("rating", { count: r.rating })}>
                  {Array.from({ length: 5 }, (_, star) => (
                    <svg key={star} viewBox="0 0 20 20" className={`size-4 ${star < r.rating! ? "fill-current" : "fill-neutral-300"}`} aria-hidden>
                      <path d="m10 1.6 2.5 5.5 6 .7-4.4 4.1 1.2 5.9L10 14.9l-5.3 2.9 1.2-5.9L1.5 7.8l6-.7Z" />
                    </svg>
                  ))}
                </p>
              ) : null}
              <blockquote className="display text-2xl leading-snug whitespace-pre-line">{r.text}</blockquote>
              <figcaption className="mt-auto text-neutral-600">{r.name}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}

const REASONS = ["barbers", "booking", "service"] as const;

async function WhyUs({ photos }: { photos: SitePhotos }) {
  const t = await getTranslations("Home");
  return (
    <section className="wrap grid gap-12 pb-(--section) lg:grid-cols-[1fr_1.3fr] lg:gap-20" aria-labelledby="home-why">
      <div className="lg:sticky lg:top-28 lg:self-start">
        <h2 id="home-why" className="display reveal text-title">
          {t("whyTitle")}
        </h2>
        <Photo src={photos.why ?? defaultPhotos.why} alt="" sizes="(min-width: 1024px) 40vw, 100vw" className="mt-10 hidden aspect-4/3 rounded-xl lg:block" />
      </div>
      <ul className="flex flex-col">
        {REASONS.map((key) => (
          <li key={key} className="reveal flex flex-col gap-2 border-t border-line py-7 last:border-b lg:py-9">
            <h3 className="section-title lg:text-3xl">{t(`why.${key}.title`)}</h3>
            <p className="max-w-xl text-neutral-600">{t(`why.${key}.text`)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Closing({ photos }: { photos: SitePhotos }) {
  const t = await getTranslations("Home");
  const tNav = await getTranslations("Nav");
  return (
    <section className="relative">
      <Photo src={photos.closing ?? defaultPhotos.closing} alt="" sizes="100vw" className="absolute! inset-0" />
      <div aria-hidden className="absolute inset-0 bg-background/70" />
      <div className="wrap relative flex flex-col items-center gap-10 py-(--section) text-center">
        <h2 className="display text-title">{t("closingTitle")}</h2>
        <Link href="/book" className="btn btn-primary btn-lg">
          {tNav("book")}
        </Link>
      </div>
    </section>
  );
}
