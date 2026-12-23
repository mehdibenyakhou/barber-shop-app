import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { googleAuthConfig } from "../config";
import { GoogleButton } from "./google-button";

/** "Continue with Google" under a form, once its keys exist. Render inside <Suspense>. */
export async function GoogleSignIn() {
  await connection(); // the keys are read when the page is asked for, not at build time
  if (!googleAuthConfig()) return null;
  const t = await getTranslations("Google");
  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-3 text-sm text-neutral-500 before:h-px before:flex-1 before:bg-neutral-300 after:h-px after:flex-1 after:bg-neutral-300">
        {t("or")}
      </p>
      <GoogleButton />
    </div>
  );
}
