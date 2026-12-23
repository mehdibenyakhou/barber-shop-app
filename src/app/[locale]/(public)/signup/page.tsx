import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthShell } from "@/components/account/auth-shell";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { GoogleSignIn } from "@/features/auth/google/components/google-sign-in";
import { Link } from "@/i18n/navigation";

export default async function SignUpPage() {
  const t = await getTranslations("Auth");
  return (
    <AuthShell title={t("signUpTitle")}>
      <Suspense>
        <SignUpForm />
      </Suspense>
      <Suspense fallback={null}>
        <GoogleSignIn />
      </Suspense>
      <p className="text-sm">
        {t("haveAccount")}{" "}
        <Link href="/login" className="link">
          {t("signIn")}
        </Link>
      </p>
    </AuthShell>
  );
}
