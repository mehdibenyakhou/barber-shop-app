import { expect, test, type Page } from "./fixtures";
import { HAIRCUT, openHeaderMenu } from "./helpers";

async function signIn(page: Page, email: string) {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(email);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("a barber books a client by phone, marks a no-show, then cancels after confirming", async ({ page }) => {
  const client = `Client tel ${Date.now()}`;
  await signIn(page, "karim@salon.test");
  await openHeaderMenu(page);
  await page.getByRole("link", { name: "Planning" }).click();
  await expect(page.getByTestId("barber-column")).toHaveCount(1); // own column only

  await page.getByRole("link", { name: "Nouveau rendez-vous" }).click();
  await page.locator(`[data-testid="choose-service"][data-id="${HAIRCUT}"]`).click();
  // A barber books in their own column: straight to the day and time.
  const days = page.getByTestId("day");
  await expect(days.first()).toBeVisible();
  for (let i = 0; i < (await days.count()); i++) {
    const chip = days.nth(i);
    const day = await chip.getAttribute("data-day");
    await chip.click();
    await expect(page.locator(`[data-testid="day"][data-day="${day}"]`)).toHaveAttribute("aria-current", "date");
    await expect(page.getByTestId("slot").first().or(page.getByTestId("no-slots"))).toBeVisible();
    if ((await page.getByTestId("slot").count()) > 1) break; // the test takes the 2nd slot
  }
  await page.getByTestId("slot").nth(1).click();
  await page.getByLabel("Nom du client").fill(client);
  await page.getByLabel("Téléphone du client (facultatif)").fill("0661 22 33 44");
  await page.getByRole("button", { name: "Enregistrer le rendez-vous" }).click();

  await expect(page.getByRole("status")).toHaveText("Rendez-vous enregistré.");
  const card = page.getByTestId("appointment").filter({ hasText: client });
  await expect(card).toContainText("+213661223344");
  await expect(card.getByTestId("appointment-status")).toHaveText("Réservé");
  await card.getByRole("button", { name: "Absent" }).click();
  await expect(page.getByTestId("appointment").filter({ hasText: client }).getByTestId("appointment-status")).toHaveText("Absent");

  // Back to "booked", then cancel: nothing happens until the second, explicit click.
  await card.getByRole("button", { name: "Annuler le statut" }).click();
  await expect(card.getByTestId("appointment-status")).toHaveText("Réservé");
  const confirm = card.getByRole("button", { name: "Confirmer l'annulation" });
  await expect(confirm).toBeHidden();
  await card.getByText("Annuler le RDV").click();
  await expect(card.getByTestId("appointment-status")).toHaveText("Réservé");
  await confirm.click();
  await expect(card.getByTestId("appointment-status")).toHaveText("Annulé");
});

test("work screens have no visitor navigation or footer", async ({ page }) => {
  await signIn(page, "owner@salon.test");
  await expect(page).toHaveURL(/\/fr$/);
  for (const path of ["/fr/staff", "/fr/owner/products"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation").first()).toBeVisible();
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
  }
});

test("the owner sees every barber side by side, and the week view", async ({ page }) => {
  await signIn(page, "owner@salon.test");
  await page.goto("/fr/staff");
  // The three seed barbers, plus any the owner tests added.
  await expect(page.getByTestId("barber-column").filter({ hasText: "Mehdi" })).toHaveCount(1);
  await expect(page.getByTestId("barber-column").filter({ hasText: "Karim" })).toHaveCount(1);
  await expect(page.getByTestId("barber-column").filter({ hasText: "Yacine" })).toHaveCount(1);
  await page.getByRole("link", { name: "Semaine" }).click();
  await expect(page.getByTestId("week-day")).toHaveCount(7);
});

test("clients cannot open the schedule", async ({ page }) => {
  await signIn(page, "0550000004");
  await page.goto("/fr/staff");
  await expect(page).toHaveURL(/\/fr\/login/);
});
