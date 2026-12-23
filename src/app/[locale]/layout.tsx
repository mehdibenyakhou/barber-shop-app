import type { Metadata, Viewport } from "next";
import { Geist, Noto_Sans_Arabic } from "next/font/google";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { locale as rootLocale } from "next/root-params";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { NotificationsSlot, ReminderBanner } from "@/components/layout/notifications";
import { PageBackdrop3D } from "@/components/layout/page-backdrop-3d";
import { UserMenu } from "@/components/layout/user-menu";
import { routing, textDirection } from "@/i18n/routing";
import "../globals.css";

const latin = Geist({ variable: "--font-latin", subsets: ["latin"] });
const arabic = Noto_Sans_Arabic({ variable: "--font-arabic", subsets: ["arabic"] });

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  const locale = await rootLocale();
  return { title: t("title"), description: t("description"), manifest: `/${locale}/manifest.webmanifest` };
}

export const viewport: Viewport = { themeColor: "#0c0b0a" };

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await rootLocale();
  if (!hasLocale(routing.locales, locale)) notFound();

  return (
    <html
      lang={locale}
      dir={textDirection(locale)}
      className={`${latin.variable} ${arabic.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <header className="relative z-20 flex items-center justify-between gap-2 p-4 sm:flex-wrap sm:gap-4">
            <div className="flex min-w-0 items-center gap-2 sm:flex-wrap">
              <Suspense fallback={<span />}>
                <UserMenu />
              </Suspense>
              <Suspense fallback={null}>
                <NotificationsSlot />
              </Suspense>
            </div>
            {/* usePathname() is request data on dynamic routes: stream it. */}
            <Suspense fallback={<span />}>
              <LanguageSwitcher />
            </Suspense>
          </header>
          <Suspense fallback={null}>
            <ReminderBanner />
          </Suspense>
          {children}
          {/* usePathname() again: streamed, so the page never waits for it. */}
          <Suspense fallback={null}>
            <PageBackdrop3D />
          </Suspense>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
