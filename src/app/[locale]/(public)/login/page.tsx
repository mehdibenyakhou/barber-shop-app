import { getTranslations } from "next-intl/server";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { Link } from "@/i18n/navigation";

export default async function LoginPage() {
  const t = await getTranslations("Auth");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t("signInTitle")}</h1>
      <SignInForm />
      <p className="text-sm">
        {t("noAccount")}{" "}
        <Link href="/signup" className="underline">
          {t("signUp")}
        </Link>
      </p>
    </main>
  );
}
