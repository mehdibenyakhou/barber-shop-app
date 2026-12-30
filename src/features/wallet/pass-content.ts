import "server-only";
import { getTranslations } from "next-intl/server";
import type { LoyaltyCard } from "@/features/loyalty/queries";
import { locales, type Locale } from "@/i18n/routing";

export type PassTexts = { program: string; stamps: string; reward: string; rewardText: string; client: string };

/** What a wallet pass shows. Texts come in every language: the phone picks its own. */
export type PassContent = {
  clientId: string;
  clientName: string;
  shopName: string;
  shopSlug: string;
  /** e.g. "3/10" */
  balance: string;
  stamps: number;
  required: number;
  texts: Record<Locale, PassTexts>;
};

export async function passContent(card: LoyaltyCard): Promise<PassContent> {
  const texts = await Promise.all(
    locales.map(async (locale) => {
      const t = await getTranslations({ locale, namespace: "Loyalty" });
      const value: PassTexts = {
        program: t("title"),
        stamps: t("stamps"),
        reward: t("reward"),
        rewardText: card.rules.reward[locale] ?? t("defaultReward"),
        client: t("client"),
      };
      return [locale, value] as const;
    }),
  );
  return {
    clientId: card.clientId,
    clientName: card.clientName,
    shopName: card.shop.name,
    shopSlug: card.shop.slug,
    balance: `${card.progress.stamps}/${card.progress.required}`,
    stamps: card.progress.stamps,
    required: card.progress.required,
    texts: Object.fromEntries(texts) as Record<Locale, PassTexts>,
  };
}
