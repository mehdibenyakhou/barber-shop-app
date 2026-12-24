import "server-only";
import { loadCard } from "@/features/loyalty/queries";
import { googleWalletConfig, siteOrigin } from "./config";
import { updateGoogleCard } from "./google";
import { passContent } from "./pass-content";

/**
 * Best effort, after a stamp or a reward: the payment is already saved, so a Google
 * outage must never surface to the staff. The next stamp sends the right total again.
 */
export async function syncGoogleCard(clientId: string): Promise<void> {
  const config = googleWalletConfig();
  if (!config) return;
  try {
    const card = await loadCard(clientId);
    if (card?.rules.enabled) await updateGoogleCard(config, await passContent(card), siteOrigin("http://localhost:3000"));
  } catch (error) {
    console.error("Google Wallet card not updated:", error instanceof Error ? error.message : "unknown error");
  }
}
