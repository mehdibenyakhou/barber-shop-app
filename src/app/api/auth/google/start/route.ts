import { connection, NextResponse, type NextRequest } from "next/server";
import { googleAuthConfig } from "@/features/auth/google/config";
import { saveGoogleCookie } from "@/features/auth/google/cookies";
import { authorizeUrl, newFlowSecrets } from "@/features/auth/google/oauth";
import { safeNext } from "@/features/auth/schemas";
import { siteOrigin } from "@/features/wallet/config";
import { isLocale } from "@/lib/shop-locale";

/** "Continue with Google": remembers this browser, then opens Google's sign-in page. */
export async function GET(request: NextRequest) {
  await connection(); // never prerender: every sign-in has its own secrets
  const config = googleAuthConfig();
  if (!config) return new NextResponse(null, { status: 404 });
  const { origin, pathname, search, searchParams } = request.nextUrl;
  const site = siteOrigin(origin);
  // Google returns to the main address only, and the cookie must be waiting there.
  if (process.env.VERCEL_ENV && site !== origin) return NextResponse.redirect(`${site}${pathname}${search}`);

  const lang = searchParams.get("lang");
  const locale = isLocale(lang) ? lang : "fr";
  const flow = newFlowSecrets();
  await saveGoogleCookie(config, "flow", { ...flow, locale, next: safeNext.parse(searchParams.get("next") ?? undefined) });
  return NextResponse.redirect(authorizeUrl(config, site, flow, locale));
}
