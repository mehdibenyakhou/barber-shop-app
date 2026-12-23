import type { Metadata, Viewport } from "next";
import { Amiri, Bodoni_Moda, Instrument_Sans, Noto_Sans_Arabic } from "next/font/google";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { locale as rootLocale } from "next/root-params";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ReminderBanner } from "@/components/layout/notifications";
import { PublicOnly } from "@/components/layout/public-only";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { routing, textDirection } from "@/i18n/routing";
import "../globals.css";

const latin = Instrument_Sans({ variable: "--font-latin", subsets: ["latin"] });
// Titles: a high-contrast face whose hairlines sharpen with size, like a blade.
const latinDisplay = Bodoni_Moda({ variable: "--font-latin-display", subsets: ["latin"], axes: ["opsz"] });
// The Arabic pair only loads where Arabic is on the page.
const arabic = Noto_Sans_Arabic({ variable: "--font-arabic", subsets: ["arabic"], preload: false });
const arabicDisplay = Amiri({ variable: "--font-arabic-display", subsets: ["arabic"], weight: "700", preload: false });

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  const locale = await rootLocale();
  return { title: t("title"), description: t("description"), manifest: `/${locale}/manifest.webmanifest` };
}

export const viewport: Viewport = { themeColor: "#090909" };

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await rootLocale();
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations("Nav");

  return (
    <html
      lang={locale}
      dir={textDirection(locale)}
      data-scroll-behavior="smooth"
      className={`${latin.variable} ${latinDisplay.variable} ${arabic.variable} ${arabicDisplay.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <a href="#content" className="btn btn-primary fixed start-4 top-2 z-50 -translate-y-20 focus:translate-y-0">
            {t("skip")}
          </a>
          <SiteHeader />
          <Suspense fallback={null}>
            <ReminderBanner />
          </Suspense>
          <div id="content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
            {children}
          </div>
          {/* usePathname() is request data on dynamic routes: streamed, so the page never waits for it. */}
          <Suspense fallback={null}>
            <PublicOnly>
              <SiteFooter />
            </PublicOnly>
          </Suspense>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
