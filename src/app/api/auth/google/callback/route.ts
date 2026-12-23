import { connection, NextResponse, type NextRequest } from "next/server";
import { googleAuthConfig } from "@/features/auth/google/config";
import { clearGoogleCookie, readGoogleCookie, saveGoogleCookie } from "@/features/auth/google/cookies";
import { exchangeCode, sameText } from "@/features/auth/google/oauth";
import { enterWithGoogle, openSession } from "@/features/auth/google/service";
import { siteOrigin } from "@/features/wallet/config";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Google's answer: the person is signed in, with an account made on the first visit. */
export async function GET(request: NextRequest) {
  await connection();
  const config = googleAuthConfig();
  if (!config) return new NextResponse(null, { status: 404 });
  const site = siteOrigin(request.nextUrl.origin);
  const { searchParams } = request.nextUrl;
  const flow = await readGoogleCookie(config, "flow");
  await clearGoogleCookie("flow");
  const go = (path: string) => NextResponse.redirect(new URL(path, site));

  if (!flow || !sameText(searchParams.get("state") ?? "", flow.state)) {
    return go(`/${flow?.locale ?? "fr"}/login?error=google_expired`);
  }
  const back = (error: string) =>
    go(`/${flow.locale}/login?${new URLSearchParams({ error, ...(flow.next ? { next: flow.next } : {}) })}`);
  const code = searchParams.get("code");
  if (!code) return back(searchParams.get("error") === "access_denied" ? "google_cancelled" : "google_failed");

  try {
    const google = await exchangeCode(config, site, code, flow);
    const admin = createAdminClient();
    const entry = await enterWithGoogle({
      admin,
      shopSlug: publicEnv().NEXT_PUBLIC_SHOP_SLUG,
      google,
      locale: flow.locale,
    });
    const ask = async (step: "link" | "password") => {
      await saveGoogleCookie(config, "pending", { step, sub: google.sub, email: google.email, next: flow.next });
      return go(`/${flow.locale}/google`);
    };
    if (entry.kind === "ask_password") return await ask("link");
    await openSession(await createClient(), admin, entry.profileId);
    return entry.passwordRemoved ? await ask("password") : go(flow.next ?? `/${flow.locale}`);
  } catch (error) {
    console.error("Google sign-in failed:", error instanceof Error ? error.message : "unknown error");
    return back("google_failed");
  }
}
