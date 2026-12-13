import { getTranslations } from "next-intl/server";

export default async function HomePage() {
  const t = await getTranslations("Home");

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 p-6 text-start">
      <h1 className="text-3xl font-semibold">{t("title")}</h1>
      <p className="text-lg text-neutral-600">{t("subtitle")}</p>
      <button
        type="button"
        disabled
        className="self-start rounded-full bg-neutral-900 px-6 py-3 text-white opacity-60"
      >
        {t("bookCta")}
      </button>
      <p className="text-sm text-neutral-500">{t("comingSoon")}</p>
    </main>
  );
}
