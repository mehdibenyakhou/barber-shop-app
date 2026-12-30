import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireOwner } from "@/lib/auth/session";

const SECTIONS = ["services", "barbers", "products", "reports", "home", "photos", "settings"] as const;

export default async function OwnerHomePage() {
  await requireOwner();
  const t = await getTranslations("Owner");
  return (
    <main className="flex flex-col gap-6">
      <h1 className="page-title">{t("title")}</h1>
      <ul className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((key) => (
          <li key={key}>
            <Link href={`/owner/${key}`} className="choice-card flex h-full flex-col gap-2 p-6!">
              <span className="section-title">{t(`${key}.title`)}</span>
              <span className="text-neutral-600">{t(`${key}.description`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
