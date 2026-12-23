import { expect, type Page } from "@playwright/test";

/** Goes through the day chips until one has free slots. */
/** Opens the first day with a free slot; `skipDays` skips today etc. (cancel cutoff). */
export async function openDayWithSlots(page: Page, skipDays = 0) {
  const days = page.getByTestId("day");
  await expect(days.first()).toBeVisible();
  const count = await days.count();
  for (let i = skipDays; i < count; i++) {
    const chip = days.nth(i);
    const day = await chip.getAttribute("data-day");
    await chip.click();
    await expect(page.locator(`[data-testid="day"][data-day="${day}"]`)).toHaveAttribute("aria-current", "date");
    await expect(page.getByTestId("slot").first().or(page.getByTestId("no-slots"))).toBeVisible();
    if ((await page.getByTestId("slot").count()) > 0) return;
  }
  throw new Error("no free slot in the next 14 days");
}

/** Seed services, picked by id because other tests add services to the same shop. */
export const HAIRCUT = "30000000-0000-0000-0000-000000000001";
export const BEARD = "30000000-0000-0000-0000-000000000002";
export function chooseService(page: Page, id: string) {
  return page.locator(`[data-testid="choose-service"][href*="service=${id}"]`).click();
}

/** Picks a free time (the first one by default), then confirms the appointment. */
export async function bookSlot(page: Page, slot = page.getByTestId("slot").first()) {
  await slot.click();
  await page.getByTestId("confirm-booking").click();
}

/** On a phone the account links and sign-out sit behind the header's menu button. */
export async function openHeaderMenu(page: Page) {
  const button = page.getByTestId("header-menu-button");
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
}

export async function newClient(page: Page, locale: "fr" | "ar") {
  const phone = `07${Math.floor(Math.random() * 1e8).toString().padStart(8, "0")}`;
  await page.goto(`/${locale}/signup`);
  // Pages from browser.newPage() skip the fixture: wait for hydration here too.
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
  await page.locator('input[name="fullName"]').fill("Client E2E");
  await page.locator('input[name="identifier"]').fill(phone);
  await page.locator('input[name="password"]').fill("Password123!");
  await page.locator('button[type="submit"]').click();
  // Creating the account is slower than a sign-in when several tests run at once.
  await expect(page.getByTestId("user-name")).toBeVisible({ timeout: 15_000 });
}

/** The seeded client, whose phone number is confirmed: the loyalty card shows. */
export async function confirmedClient(page: Page, locale: "fr" | "ar") {
  await page.goto(`/${locale}/login`);
  await page.locator('input[name="identifier"]').fill("0550000004");
  await page.locator('input[name="password"]').fill("Password123!");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByTestId("user-name")).toBeVisible({ timeout: 15_000 });
}

/**
 * Clicks a random free slot of the open day; if another test took it meanwhile
 * ("slot taken"), tries again with the fresh slots. Returns the day booked.
 */
export async function bookAFreeSlot(page: Page): Promise<string> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const day = (await page.locator('[data-testid="day"][aria-current="date"]').getAttribute("data-day"))!;
    const slots = page.getByTestId("slot");
    const count = await slots.count();
    if (count === 0) {
      await openDayWithSlots(page, 1);
      continue;
    }
    await bookSlot(page, slots.nth(Math.floor(Math.random() * count)));
    // Inside <main>: Next.js's route announcer also has role="alert".
    await expect(page.getByTestId("confirmation").or(page.getByRole("main").getByRole("alert"))).toBeVisible({ timeout: 15_000 });
    if (await page.getByTestId("confirmation").isVisible()) return day;
  }
  throw new Error("could not book a free slot");
}
