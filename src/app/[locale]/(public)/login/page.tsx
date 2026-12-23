import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { GoogleSignIn } from "@/features/auth/google/components/google-sign-in";

export default async function LoginPage() {
  const t = await getTranslations("Auth");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t("signInTitle")}</h1>
      {/* Reads ?next= (request data). */}
      <Suspense>
        <SignInForm />
      </Suspense>
      <Suspense fallback={null}>
        <GoogleSignIn />
      </Suspense>
    </main>
  );
}
