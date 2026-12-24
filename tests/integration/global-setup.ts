import { adminClient, SEED } from "./helpers";

/**
 * The other files book the seed shop many years ahead so that runs never collide. Open its calendar
 * while they run, then put back the site's 14 days (tested in booking-rules.test.ts).
 */
async function setDaysAhead(days: number) {
  const { error } = await adminClient().from("shops").update({ booking_days_ahead: days }).eq("slug", SEED.shopSlug);
  if (error) throw error;
}

export default async function setup() {
  await setDaysAhead(36_500);
  return () => setDaysAhead(14);
}
