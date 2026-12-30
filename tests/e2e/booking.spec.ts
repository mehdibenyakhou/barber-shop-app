import { expect, test } from "./fixtures";
import { BEARD, bookSlot, chooseService, HAIRCUT, newClient, openDayWithSlots } from "./helpers";

test("a client books in 4 steps (French)", async ({ page }) => {
  await newClient(page, "fr");
  await page.goto("/fr");
  await page.getByTestId("hero").getByRole("link", { name: "Réserver" }).click();
  await chooseService(page, HAIRCUT); // step 1
  await page.getByTestId("choose-barber").filter({ hasText: "Karim" }).click(); // step 2
  const { slots } = await openDayWithSlots(page);
  const time = await slots.first().locator("span").first().innerText();
  await slots.first().click(); // step 3: day and time
  await expect(page.getByTestId("booking-summary")).toContainText(time);
  await page.getByTestId("confirm-booking").click(); // step 4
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
  // One column per barber; the time tapped books that barber.
  const { slots } = await openDayWithSlots(page);
  expect(await page.getByTestId("calendar-column").count()).toBeGreaterThanOrEqual(3);
  await page.getByTestId("calendar-column").filter({ hasText: "Yacine" }).getByTestId("slot").last().or(slots.last()).last().click();
  await page.getByTestId("confirm-booking").click();
  await expect(page.getByTestId("confirmation")).toContainText("تم تأكيد الموعد");
});

test("signing in from the booking page comes back to it", async ({ page }) => {
  await page.goto("/fr/book");
  await chooseService(page, HAIRCUT);
  await page.getByTestId("choose-barber").filter({ hasText: "Yacine" }).click();
  const { slots } = await openDayWithSlots(page);
  const time = await slots.first().locator("span").first().innerText();
  await bookSlot(page, slots.first());
  await expect(page).toHaveURL(/\/fr\/login\?next=/);
  await page.locator('input[name="identifier"]').fill("0550000004");
  await page.locator('input[name="password"]').fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/fr\/book\?/);
  // The chosen time is kept: only the confirmation is left.
  await expect(page.getByTestId("booking-summary")).toContainText(time);
  await expect(page.getByTestId("confirm-booking")).toBeVisible();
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
  }
  const { day, slots } = await openDayWithSlots(a);
  const slotText = await slots.first().locator("span").first().innerText();
  const same = (page: typeof a) => page.locator(`[data-testid="calendar-column"][data-key="${day}"]`).getByTestId("slot").filter({ hasText: slotText });
  await same(a).click(); // A is on the confirmation step...
  await expect(a.getByTestId("confirm-booking")).toBeVisible();
  await bookSlot(b, same(b)); // ...when B takes that time
  await expect(b.getByTestId("confirmation")).toBeVisible();
  await a.getByTestId("confirm-booking").click();
  await expect(a.getByRole("alert").filter({ hasText: "vient d'être pris" })).toBeVisible();
  await expect(same(a)).toHaveCount(0);
  // The time is shown as taken, and nothing says by whom.
  const column = a.locator(`[data-testid="calendar-column"][data-key="${day}"]`);
  await expect(column.getByTestId("taken").first()).toHaveText("Pris");
  await expect(column).not.toContainText("Client E2E");
});

test("a barber chosen on the home page stays chosen", async ({ page }) => {
  await page.goto("/fr");
  await page.getByRole("link", { name: "Réserver avec Yacine" }).click();
  await chooseService(page, HAIRCUT);
  await expect(page.getByTestId("booking-summary")).toContainText("Yacine");
  await expect(page.getByTestId("calendar-column").first()).toBeVisible();
});

test("a time that is not free cannot be confirmed", async ({ page }) => {
  await page.goto(`/fr/book?service=${HAIRCUT}&barber=any&time=2020-01-01T03:00:00.000Z`);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page.getByTestId("confirm-booking")).toHaveCount(0);
});

test("the calendar opens on the day asked for", async ({ page }) => {
  await page.goto(`/fr/book?service=${HAIRCUT}`);
  await page.getByTestId("choose-barber").filter({ hasText: "Karim" }).click();
  const { day, slots } = await openDayWithSlots(page, 5);
  const address = new URL(page.url());
  address.searchParams.set("day", day);
  await page.goto(address.toString());
  await expect(page.locator(`[data-testid="calendar-column"][data-key="${day}"] h3`)).toBeInViewport();
  await page.locator('[role="region"]').scrollIntoViewIfNeeded();
  await expect(slots.first()).toBeInViewport();
  await expect(page.getByTestId("calendar-column").first()).not.toBeInViewport();
});
