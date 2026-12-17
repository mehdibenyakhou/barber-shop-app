import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { Link } from "@/i18n/navigation";

export default async function SignUpPage() {
  const t = await getTranslations("Auth");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t("signUpTitle")}</h1>
      <Suspense>
        <SignUpForm />
      </Suspense>
      <p className="text-sm">
        {t("haveAccount")}{" "}
        <Link href="/login" className="underline">
          {t("signIn")}
        </Link>
      </p>
    </main>
  );
}
