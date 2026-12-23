import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { GoogleLinkForm, GooglePasswordForm } from "@/features/auth/google/components/finish-forms";
import { googleAuthConfig } from "@/features/auth/google/config";
import { readGoogleCookie } from "@/features/auth/google/cookies";

/** The rare question left after Google. Most people never see this page. */
async function Finish() {
  await connection(); // the keys are read when the page is asked for, not at build time
  const t = await getTranslations("Google");
  const locale = await getLocale();
  const config = googleAuthConfig();
  const google = config && (await readGoogleCookie(config, "pending"));
  if (!google) redirect(`/${locale}/login?error=google_expired`);

  const linking = google.step === "link";
  return (
    <>
      <h1 className="text-2xl font-semibold">{t(linking ? "linkTitle" : "passwordTitle")}</h1>
      <p className="text-sm text-neutral-600">
        {t("signedInAs")} <bdi>{google.email}</bdi>
      </p>
      <p className="text-sm">{t(linking ? "emailKnown" : "passwordRemoved")}</p>
      {linking ? (
        <GoogleLinkForm />
      ) : (
        <>
          {/* A full page load: the header must show the session that was just opened. */}
          <a href={google.next ?? `/${locale}`} className="btn btn-primary btn-lg">
            {t("continue")}
          </a>
          <details className="choice-card">
            <summary className="cursor-pointer text-sm font-medium">{t("choosePassword")}</summary>
            <div className="mt-4">
              <GooglePasswordForm />
            </div>
          </details>
        </>
      )}
    </>
  );
}

export default async function GoogleFinishPage() {
  const tBooking = await getTranslations("Booking");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 p-6">
      <Suspense fallback={<p className="text-sm text-neutral-500">{tBooking("loading")}</p>}>
        <Finish />
      </Suspense>
    </main>
  );
}
