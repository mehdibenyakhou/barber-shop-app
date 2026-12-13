import { expect, test } from "@playwright/test";
import { BEARD, chooseService, HAIRCUT, newClient, openDayWithSlots } from "./helpers";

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
