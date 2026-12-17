import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, locale: "fr" | "ar", identifier: string) {
  await page.goto(`/${locale}/login`);
  await page.locator('input[name="identifier"]').fill(identifier);
  await page.locator('input[name="password"]').fill("Password123!");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

/** Goes through the day chips until one has free slots. */
async function openDayWithSlots(page: Page) {
  const days = page.getByTestId("day");
  await expect(days.first()).toBeVisible();
  const count = await days.count();
  for (let i = 0; i < count; i++) {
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
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const BEARD = "30000000-0000-0000-0000-000000000002";
function chooseService(page: Page, id: string) {
  return page.locator(`[data-testid="choose-service"][href*="service=${id}"]`).click();
}

async function newClient(page: Page, locale: "fr" | "ar") {
  const phone = `07${Math.floor(Math.random() * 1e8).toString().padStart(8, "0")}`;
  await page.goto(`/${locale}/signup`);
  await page.locator('input[name="fullName"]').fill("Client E2E");
  await page.locator('input[name="phone"]').fill(phone);
  await page.locator('input[name="password"]').fill("Password123!");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("a client books in 3 steps (French)", async ({ page }) => {
  await newClient(page, "fr");
  await page.goto("/fr");
  await page.getByRole("link", { name: "Prendre rendez-vous" }).click();
  await chooseService(page, HAIRCUT); // step 1
  await page.getByTestId("choose-barber").filter({ hasText: "Karim" }).click(); // step 2
  await openDayWithSlots(page);
  const time = await page.getByTestId("slot").first().innerText();
  await page.getByTestId("slot").first().click(); // step 3
  await expect(page.getByTestId("confirmation")).toContainText("Rendez-vous confirmé");
  await expect(page.getByTestId("confirmation")).toContainText("Karim");
  await expect(page.getByTestId("confirmation")).toContainText(time);
});

test("a client books with any barber (Arabic, right-to-left)", async ({ page }) => {
  await newClient(page, "ar");
  await page.goto("/ar/book");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await chooseService(page, HAIRCUT);
  await page.getByTestId("choose-barber").filter({ hasText: "أي حلاق" }).click();
  await openDayWithSlots(page);
  await page.getByTestId("slot").first().click();
  await expect(page.getByTestId("confirmation")).toContainText("تم تأكيد الموعد");
});

test("signing in from the booking page comes back to it", async ({ page }) => {
  await page.goto("/fr/book");
  await chooseService(page, HAIRCUT);
  await page.getByTestId("choose-barber").filter({ hasText: "Yacine" }).click();
  await openDayWithSlots(page);
  await page.getByTestId("slot").first().click();
  await expect(page).toHaveURL(/\/fr\/login\?next=/);
  await page.locator('input[name="identifier"]').fill("0550000004");
  await page.locator('input[name="password"]').fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/fr\/book\?/);
  await expect(page.getByTestId("slot").first()).toBeVisible();
});

test("a slot taken meanwhile shows a clear message and fresh slots", async ({ browser }) => {
  const a = await browser.newPage();
  const b = await browser.newPage();
  await newClient(a, "fr");
  await newClient(b, "fr");
  for (const page of [a, b]) {
    await page.goto("/fr/book");
    await chooseService(page, BEARD);
    await page.getByTestId("choose-barber").filter({ hasText: "Yacine" }).click();
    await openDayWithSlots(page);
  }
  const slotText = await a.getByTestId("slot").first().innerText();
  await b.getByTestId("slot").filter({ hasText: slotText }).click();
  await expect(b.getByTestId("confirmation")).toBeVisible();
  await a.getByTestId("slot").filter({ hasText: slotText }).click();
  await expect(a.getByRole("alert").filter({ hasText: "vient d'être pris" })).toBeVisible();
  await expect(a.getByTestId("slot").filter({ hasText: slotText })).toHaveCount(0);
});
