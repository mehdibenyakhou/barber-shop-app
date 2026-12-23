import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { GoogleLinkForm, GoogleSignUpForm } from "@/features/auth/google/components/finish-forms";
import { googleAuthConfig } from "@/features/auth/google/config";
import { readGoogleCookie } from "@/features/auth/google/cookies";
import { accountUsesEmail } from "@/features/auth/google/service";
import { createAdminClient } from "@/lib/supabase/admin";

/** Google said who this is; the shop does not know this Google account yet. */
async function Finish() {
  await connection(); // the keys are read when the page is asked for, not at build time
  const t = await getTranslations("Google");
  const config = googleAuthConfig();
  const google = config && (await readGoogleCookie(config, "pending"));
  if (!google) redirect(`/${await getLocale()}/login?error=google_expired`);

  const known = await accountUsesEmail(createAdminClient(), google.email);
  return (
    <>
      <p className="text-sm text-neutral-600">
        {t("signedInAs")} <bdi>{google.email}</bdi>
      </p>
      {known ? (
        <>
          <p className="text-sm">{t("emailKnown")}</p>
          <GoogleLinkForm identifier={google.email} />
          <details className="choice-card">
            <summary className="cursor-pointer text-sm font-medium">{t("notMine")}</summary>
            <div className="mt-4 flex flex-col gap-4">
              <p className="text-sm">{t("notMineIntro")}</p>
              <GoogleSignUpForm name={google.name} />
            </div>
          </details>
        </>
      ) : (
        <>
          <GoogleSignUpForm name={google.name} />
          <details className="choice-card">
            <summary className="cursor-pointer text-sm font-medium">{t("haveAccount")}</summary>
            <div className="mt-4 flex flex-col gap-4">
              <p className="text-sm">{t("linkIntro")}</p>
              <GoogleLinkForm identifier="" />
            </div>
          </details>
        </>
      )}
    </>
  );
}

export default async function GoogleFinishPage() {
  const t = await getTranslations("Google");
  const tBooking = await getTranslations("Booking");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t("finishTitle")}</h1>
      <Suspense fallback={<p className="text-sm text-neutral-500">{tBooking("loading")}</p>}>
        <Finish />
      </Suspense>
    </main>
  );
}
