import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("NotFound");
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 py-24 text-center">
      <h1 className="page-title">{t("title")}</h1>
      <p className="text-neutral-600">{t("text")}</p>
      <Link href="/" className="btn btn-secondary">
        {t("backHome")}
      </Link>
    </main>
  );
}
