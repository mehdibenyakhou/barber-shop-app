import { expect, test } from "./fixtures";
import { bookAFreeSlot, bookSlot, chooseService, HAIRCUT, newClient, openDayWithSlots, openHeaderMenu } from "./helpers";

test("a client moves then cancels a booking from 'My appointments'", async ({ page }) => {
  await newClient(page, "fr");
  await page.goto("/fr/book");
  await chooseService(page, HAIRCUT);
  await page.getByTestId("choose-barber").filter({ hasText: "Karim" }).click();
  await openDayWithSlots(page, 1); // not today: it may already be past the change cutoff
  await bookSlot(page);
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
  await bookSlot(page, page.getByTestId("slot").last());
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

test("the sixth move of one appointment is refused with a clear message", async ({ page }) => {
  test.slow();
  await newClient(page, "fr");
  await page.goto("/fr/book");
  await chooseService(page, HAIRCUT);
  await page.getByTestId("choose-barber").filter({ hasText: "Karim" }).click();
  await openDayWithSlots(page, 8); // other tests book the first days
  await bookAFreeSlot(page);

  /** Tries to move the visit and returns the site's answer; another test may take a time meanwhile. */
  const move = async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      await page.goto("/fr/my-bookings");
      await page.getByTestId("reschedule").click();
      await openDayWithSlots(page, 8);
      const slots = page.getByTestId("slot");
      await slots.nth(Math.floor(Math.random() * (await slots.count()))).click();
      const confirm = page.getByTestId("confirm-booking");
      const answer = page.getByText(/^(Rendez-vous déplacé|Ce créneau vient d'être pris|Vous avez fait beaucoup)/);
      await expect(confirm.or(answer)).toBeVisible();
      if (await confirm.isVisible()) {
        await confirm.click();
        await expect(answer).toBeVisible();
      }
      const text = await answer.innerText();
      if (!text.includes("vient d'être pris")) return text;
    }
    throw new Error("no free time to move to");
  };
  for (let i = 0; i < 5; i++) expect(await move()).toBe("Rendez-vous déplacé.");
  expect(await move()).toContain("Vous avez fait beaucoup de changements");
});
