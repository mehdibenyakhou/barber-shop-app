import { getTranslations } from "next-intl/server";

const SECTIONS = ["data", "google", "use", "storage", "rights"] as const;

/** Linked from the home page and from Google's consent screen. */
export default async function PrivacyPage() {
  const t = await getTranslations("Privacy");
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {SECTIONS.map((key) => (
        <section key={key} className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">{t(`${key}.title`)}</h2>
          <p className="text-sm text-neutral-600">{t(`${key}.text`)}</p>
        </section>
      ))}
    </main>
  );
}
