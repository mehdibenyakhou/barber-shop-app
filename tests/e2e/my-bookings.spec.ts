import { expect, test } from "./fixtures";
import { chooseService, HAIRCUT, newClient, openDayWithSlots, openHeaderMenu } from "./helpers";

test("a client moves then cancels a booking from 'My appointments'", async ({ page }) => {
  await newClient(page, "fr");
  await page.goto("/fr/book");
  await chooseService(page, HAIRCUT);
  await page.getByTestId("choose-barber").filter({ hasText: "Karim" }).click();
  await openDayWithSlots(page, 1); // not today: it may already be past the change cutoff
  await page.getByTestId("slot").first().click();
  await expect(page.getByTestId("confirmation")).toBeVisible();

  await openHeaderMenu(page);
  await page.getByRole("link", { name: "Mes rendez-vous" }).first().click();
  const booking = page.getByTestId("upcoming-booking");
  await expect(booking).toHaveCount(1);
  const before = await booking.innerText();

  // Move: same barber, another time.
  await booking.getByTestId("reschedule").click();
  await expect(page.getByRole("heading", { name: "Déplacer le rendez-vous" })).toBeVisible();
  await openDayWithSlots(page, 1);
  await page.getByTestId("slot").last().click();
  await expect(page.getByRole("status")).toHaveText("Rendez-vous déplacé.");
  await expect(page.getByTestId("upcoming-booking")).toHaveCount(1);
  await expect(page.getByTestId("upcoming-booking")).toContainText("Karim");
  expect(await page.getByTestId("upcoming-booking").innerText()).not.toBe(before);

  // Cancel: only the second, explicit click sends it.
  await expect(page.getByTestId("cancel-confirm")).toBeHidden();
  await page.getByTestId("upcoming-booking").getByTestId("cancel").click();
  await page.getByTestId("cancel-confirm").click();
  await expect(page.getByRole("status")).toHaveText("Rendez-vous annulé.");
  await expect(page.getByTestId("upcoming-booking")).toHaveCount(0);
  await expect(page.getByTestId("past-booking").first()).toContainText("Annulé");
});

test("'My appointments' asks visitors to sign in", async ({ page }) => {
  await page.goto("/fr/my-bookings");
  await expect(page).toHaveURL(/\/fr\/login\?next=%2Ffr%2Fmy-bookings/);
});
