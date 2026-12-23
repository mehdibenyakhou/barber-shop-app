import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthShell } from "@/components/account/auth-shell";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { GoogleSignIn } from "@/features/auth/google/components/google-sign-in";

export default async function LoginPage() {
  const t = await getTranslations("Auth");
  return (
    <AuthShell title={t("signInTitle")}>
      {/* Reads ?next= (request data). */}
      <Suspense>
        <SignInForm />
      </Suspense>
      <Suspense fallback={null}>
        <GoogleSignIn />
      </Suspense>
    </AuthShell>
  );
}
