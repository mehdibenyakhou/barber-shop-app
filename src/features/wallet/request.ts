import "server-only";
import type { NextRequest } from "next/server";
import { loadOwnCard } from "@/features/loyalty/queries";
import { getCurrentProfile } from "@/lib/auth/session";
import { isLocale } from "@/lib/shop-locale";
import { siteOrigin } from "./config";
import { passContent } from "./pass-content";

/** Shared start of both wallet routes: the signed-in client's own card, or where to send them. */
export async function walletRequest(request: NextRequest) {
  const lang = request.nextUrl.searchParams.get("lang");
  const locale = isLocale(lang) ? lang : "fr";
  const page = `/${locale}/loyalty`;
  const profile = await getCurrentProfile();
  if (!profile) return { redirectTo: `/${locale}/login?next=${encodeURIComponent(page)}` } as const;
  const card = await loadOwnCard(profile.id);
  if (!card?.rules.enabled) return { redirectTo: page } as const;
  return { content: await passContent(card), origin: siteOrigin(request.nextUrl.origin), errorUrl: `${page}?error=wallet` } as const;
}
