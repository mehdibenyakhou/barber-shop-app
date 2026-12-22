import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { locale as rootLocale } from "next/root-params";
import { routing } from "./routing";

export default getRequestConfig(async ({ locale: explicit }) => {
  // getTranslations({ locale }) asks for one language: needed to show several at once, and in
  // Route Handlers, where the root params (the language of the URL) are not available.
  const requested = explicit ?? (await rootLocale());
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale,
    timeZone: "Africa/Algiers",
    messages: (await import(`./messages/${locale}.json`)).default,
  };
});
