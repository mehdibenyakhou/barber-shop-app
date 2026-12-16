import type { NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { defineRouting } from "next-intl/routing";
import { locales, routing, type Locale } from "./i18n/routing";
import { isLocale, shopDefaultLocale } from "./lib/shop-locale";
import { refreshSession } from "./lib/supabase/proxy";

// One i18n proxy per possible default language: a URL without a language goes to
// the visitor's remembered language, else to the shop's default language (owner setting).
const intlByDefault = Object.fromEntries(
  locales.map((l) => [l, createMiddleware(defineRouting({ ...routing, defaultLocale: l }))]),
) as Record<Locale, ReturnType<typeof createMiddleware>>;

function hasLocalePrefix(pathname: string): boolean {
  const first = pathname.split("/")[1];
  return isLocale(first);
}

export default async function proxy(request: NextRequest) {
  let defaultLocale: Locale = routing.defaultLocale;
  if (!hasLocalePrefix(request.nextUrl.pathname)) {
    const remembered = request.cookies.get("NEXT_LOCALE")?.value;
    defaultLocale = isLocale(remembered) ? remembered : await shopDefaultLocale();
  }
  const response = intlByDefault[defaultLocale](request);
  return refreshSession(request, response);
}

export const config = {
  // Every path except API routes, Next.js internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
