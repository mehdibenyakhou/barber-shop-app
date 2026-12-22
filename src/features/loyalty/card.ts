import type { Locale } from "@/i18n/routing";

/** The shop's loyalty rules (owner settings). */
export type LoyaltyRules = {
  enabled: boolean;
  stampsRequired: number;
  /** Reward text per language; null = the default text of the app. */
  reward: Record<Locale, string | null>;
};

export type CardProgress = {
  /** Stamps to draw on the card, never more than it holds. */
  stamps: number;
  required: number;
  /** Stamps still missing before the reward. */
  missing: number;
  /** Stamps beyond a full card; they stay for the next one. */
  extra: number;
  full: boolean;
};

export function cardProgress(balance: number, required: number): CardProgress {
  const total = Math.max(0, balance);
  return {
    stamps: Math.min(total, required),
    required,
    missing: Math.max(0, required - total),
    extra: Math.max(0, total - required),
    full: total >= required,
  };
}

type RulesRow = {
  loyalty_enabled: boolean;
  loyalty_stamps_required: number;
  loyalty_reward_fr: string | null;
  loyalty_reward_ar: string | null;
  loyalty_reward_en: string | null;
};

export const RULES_COLUMNS = "loyalty_enabled, loyalty_stamps_required, loyalty_reward_fr, loyalty_reward_ar, loyalty_reward_en";

export function toRules(row: RulesRow): LoyaltyRules {
  return {
    enabled: row.loyalty_enabled,
    stampsRequired: row.loyalty_stamps_required,
    reward: { fr: row.loyalty_reward_fr, ar: row.loyalty_reward_ar, en: row.loyalty_reward_en },
  };
}
