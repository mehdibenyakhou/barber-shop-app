import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function OwnerHomePage() {
  const t = await getTranslations("Owner");
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <ul className="grid gap-3 sm:grid-cols-2">
        <li>
          <Link href="/owner/services" className="block rounded-lg border border-neutral-200 p-4">
            <span className="font-medium">{t("services.title")}</span>
            <p className="text-sm text-neutral-600">{t("services.description")}</p>
          </Link>
        </li>
        <li>
          <Link href="/owner/barbers" className="block rounded-lg border border-neutral-200 p-4">
            <span className="font-medium">{t("barbers.title")}</span>
            <p className="text-sm text-neutral-600">{t("barbers.description")}</p>
          </Link>
        </li>
        <li>
          <Link href="/owner/home" className="block rounded-lg border border-neutral-200 p-4">
            <span className="font-medium">{t("home.title")}</span>
            <p className="text-sm text-neutral-600">{t("home.description")}</p>
          </Link>
        </li>
      </ul>
    </main>
  );
}
