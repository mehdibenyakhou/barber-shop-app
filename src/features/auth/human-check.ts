import "server-only";
import { checkBotId } from "botid/server";

const MAX_WAIT_MS = 4_000;

/**
 * Invisible check that a person, not a script, sent the sign-up or guest booking form, or asked for an SMS code (Vercel BotID, free level).
 * It exists only on Vercel; the browser side is in src/instrumentation-client.ts.
 */
export async function looksLikeRobot(): Promise<boolean> {
  if (!process.env.NEXT_PUBLIC_HUMAN_CHECK) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { isBot } = await Promise.race([
      checkBotId({ advancedOptions: { checkLevel: "basic" } }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("no answer in time")), MAX_WAIT_MS);
      }),
    ]);
    return isBot;
  } catch (error) {
    // An outage must not stop real clients; the limit per visitor still applies.
    console.error("Human check unavailable:", error instanceof Error ? error.message : "unknown error");
    return false;
  } finally {
    clearTimeout(timer);
  }
}
