import { getTranslations } from "next-intl/server";

const SECTIONS = ["data", "google", "use", "storage", "rights"] as const;

/** Linked from the home page and from Google's consent screen. */
export default async function PrivacyPage() {
  const t = await getTranslations("Privacy");
  return (
    <main className="wrap flex max-w-3xl flex-1 flex-col gap-10 py-12 lg:py-20">
      <h1 className="page-title">{t("title")}</h1>
      {SECTIONS.map((key) => (
        <section key={key} className="flex flex-col gap-3 border-t border-line pt-6">
          <h2 className="section-title">{t(`${key}.title`)}</h2>
          <p className="text-neutral-600">{t(`${key}.text`)}</p>
        </section>
      ))}
    </main>
  );
}
