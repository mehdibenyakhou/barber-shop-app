import { connection, NextResponse, type NextRequest } from "next/server";
import { googleAuthConfig } from "@/features/auth/google/config";
import { clearGoogleCookie, readGoogleCookie, saveGoogleCookie } from "@/features/auth/google/cookies";
import { exchangeCode, sameText } from "@/features/auth/google/oauth";
import { openSession, profileForGoogle } from "@/features/auth/google/service";
import { siteOrigin } from "@/features/wallet/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Google's answer: a known Google account signs in, a new one goes on to finish its account. */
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
    const profileId = await profileForGoogle(admin, google.sub);
    if (!profileId) {
      await saveGoogleCookie(config, "pending", { ...google, next: flow.next });
      return go(`/${flow.locale}/google`);
    }
    await openSession(await createClient(), admin, profileId);
    return go(flow.next ?? `/${flow.locale}`);
  } catch (error) {
    console.error("Google sign-in failed:", error instanceof Error ? error.message : "unknown error");
    return back("google_failed");
  }
}
