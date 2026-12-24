import { expect, test } from "./fixtures";
import { BEARD, bookSlot, chooseService, HAIRCUT, newClient, openDayWithSlots } from "./helpers";

test("a client books in 5 steps (French)", async ({ page }) => {
  await newClient(page, "fr");
  await page.goto("/fr");
  await page.getByTestId("hero").getByRole("link", { name: "Réserver" }).click();
  await chooseService(page, HAIRCUT); // step 1
  await page.getByTestId("choose-barber").filter({ hasText: "Karim" }).click(); // step 2
  await openDayWithSlots(page);
  const time = await page.getByTestId("slot").first().innerText();
  await page.getByTestId("slot").first().click(); // steps 3 and 4: day and time
  await expect(page.getByTestId("booking-summary")).toContainText(time);
  await page.getByTestId("confirm-booking").click(); // step 5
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
  await bookSlot(page);
  await expect(page.getByTestId("confirmation")).toContainText("تم تأكيد الموعد");
});

test("signing in from the booking page comes back to it", async ({ page }) => {
  await page.goto("/fr/book");
  await chooseService(page, HAIRCUT);
  await page.getByTestId("choose-barber").filter({ hasText: "Yacine" }).click();
  await openDayWithSlots(page);
  const time = await page.getByTestId("slot").first().innerText();
  await bookSlot(page);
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
    await openDayWithSlots(page);
  }
  const slotText = await a.getByTestId("slot").first().innerText();
  await a.getByTestId("slot").filter({ hasText: slotText }).click(); // A is on the confirmation step...
  await expect(a.getByTestId("confirm-booking")).toBeVisible();
  await bookSlot(b, b.getByTestId("slot").filter({ hasText: slotText })); // ...when B takes that time
  await expect(b.getByTestId("confirmation")).toBeVisible();
  await a.getByTestId("confirm-booking").click();
  await expect(a.getByRole("alert").filter({ hasText: "vient d'être pris" })).toBeVisible();
  await expect(a.getByTestId("slot").filter({ hasText: slotText })).toHaveCount(0);
});

test("a barber chosen on the home page stays chosen", async ({ page }) => {
  await page.goto("/fr");
  await page.getByRole("link", { name: "Réserver avec Yacine" }).click();
  await chooseService(page, HAIRCUT);
  await expect(page.getByTestId("booking-summary")).toContainText("Yacine");
  await expect(page.getByTestId("day").first()).toBeVisible();
});

test("a time that is not free cannot be confirmed", async ({ page }) => {
  await page.goto(`/fr/book?service=${HAIRCUT}&barber=any&time=2020-01-01T03:00:00.000Z`);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page.getByTestId("confirm-booking")).toHaveCount(0);
});
