import { getTranslations } from "next-intl/server";
import { Logo, ShopName } from "@/components/layout/logo";
import { OpeningHours } from "@/components/layout/opening-hours";
import { FormPages } from "@/components/layout/public-only";
import { SiteNav } from "@/components/layout/site-nav";
import { loadHomeData, NETWORK_NAMES, SOCIAL_NETWORKS } from "@/features/home/content";
import { Link } from "@/i18n/navigation";

/** One line under the forms, the full footer elsewhere. Reads the path: render inside <Suspense>. */
export function SiteFooter() {
  return <FormPages forms={<ShortFooter />} others={<FullFooter />} />;
}

async function ShortFooter() {
  const [t, { content }] = await Promise.all([getTranslations("Footer"), loadHomeData()]);
  const phone = content.contact?.phone;
  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4 text-sm text-neutral-500">
        <span dir="auto">
          <ShopName />
        </span>
        {phone ? <PhoneLink phone={phone} className="link py-1.5" /> : null}
        <Link href="/privacy" className="py-1.5 hover:text-gold-light">
          {t("privacy")}
        </Link>
      </div>
    </footer>
  );
}

function PhoneLink({ phone, className }: { phone: string; className: string }) {
  return (
    <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} dir="ltr" className={className}>
      {phone}
    </a>
  );
}

/** Contact details, opening hours and navigation. Only shows what the shop has filled in. */
async function FullFooter() {
  const [t, { content, hours }] = await Promise.all([getTranslations("Footer"), loadHomeData()]);
  const { address, phone, maps, ...links } = content.contact ?? {};
  const networks = SOCIAL_NETWORKS.filter((n) => links[n]);

  return (
    <footer id="contact" className="mt-auto border-t border-line bg-surface">
      <div className="wrap grid gap-x-12 gap-y-12 py-16 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:py-20">
        <div className="flex flex-col items-start gap-6">
          <Logo />
          {address || phone ? (
            <section className="flex flex-col gap-2 text-neutral-600" aria-labelledby="footer-visit">
              <h2 id="footer-visit" className="text-sm text-foreground">
                {t("visit")}
              </h2>
              {address ? <address className="max-w-64 not-italic">{address}</address> : null}
              {phone ? <PhoneLink phone={phone} className="link self-start text-lg" /> : null}
              {maps ? (
                <a href={maps} target="_blank" rel="noreferrer" className="link self-start">
                  {t("map")}
                </a>
              ) : null}
            </section>
          ) : null}
        </div>

        <section aria-labelledby="footer-explore">
          <h2 id="footer-explore" className="mb-4 text-sm">
            {t("explore")}
          </h2>
          <SiteNav className="flex flex-col items-start gap-1" linkClassName="nav-link" label={t("explore")} />
        </section>

        {networks.length ? (
          <section aria-labelledby="footer-follow">
            <h2 id="footer-follow" className="mb-4 text-sm">
              {t("follow")}
            </h2>
            <ul className="flex flex-col items-start gap-1">
              {networks.map((n) => (
                <li key={n}>
                  <a href={links[n]} target="_blank" rel="noreferrer" className="nav-link inline-block">
                    {NETWORK_NAMES[n]}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {hours.length ? (
          <section aria-labelledby="footer-hours" className="lg:col-start-4">
            <h2 id="footer-hours" className="mb-4 text-sm">
              {t("hours")}
            </h2>
            <OpeningHours hours={hours} />
          </section>
        ) : null}
      </div>
      <div className="wrap flex flex-wrap items-center justify-between gap-4 border-t border-line py-6 text-sm text-neutral-500">
        <span dir="auto">
          <ShopName />
        </span>
        <Link href="/privacy" className="py-1.5 hover:text-gold-light">
          {t("privacy")}
        </Link>
      </div>
    </footer>
  );
}
