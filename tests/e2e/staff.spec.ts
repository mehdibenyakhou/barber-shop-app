import { expect, test, type Page } from "./fixtures";
import { HAIRCUT, newClient, openDayWithSlots, openHeaderMenu, openVisit } from "./helpers";

async function signIn(page: Page, email: string) {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(email);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("the owner books a client by phone, marks a no-show, then cancels after confirming", async ({ page }) => {
  const client = `Client tel ${Date.now()}`;
  await signIn(page, "owner@salon.test");
  await openHeaderMenu(page);
  await page.getByRole("link", { name: "Planning" }).click();

  await page.getByRole("link", { name: "Nouveau rendez-vous" }).click();
  await page.locator(`[data-testid="choose-service"][data-id="${HAIRCUT}"]`).click();
  await page.getByTestId("choose-barber").filter({ hasText: "Yacine" }).click();
  await openDayWithSlots(page, 1, 2); // the test takes the 2nd slot
  await page.getByTestId("slot").nth(1).click();
  await page.getByLabel("Nom du client").fill(client);
  await page.getByLabel("Téléphone du client (facultatif)").fill("0661 22 33 44");
  await page.getByRole("button", { name: "Enregistrer le rendez-vous" }).click();

  await expect(page.getByRole("status")).toHaveText("Rendez-vous enregistré.");
  const card = await openVisit(page, client);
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

test("a barber books for a client with an account, and has no other tools of the owner", async ({ page, browser }) => {
  const visitor = await browser.newPage();
  const phone = await newClient(visitor, "fr");
  await visitor.close();
  await signIn(page, "karim@salon.test");
  await page.goto("/fr/staff");
  await expect(page.getByTestId("barber-column")).toHaveCount(1); // own column only
  await expect(page.getByRole("link", { name: "File d'attente" })).toHaveCount(0);

  // There is no name to type: the client is picked in a list.
  await page.goto("/fr/staff/new");
  await expect(page.getByTestId("choose-service")).toHaveCount(0);
  await page.getByRole("searchbox").fill(phone);
  await page.getByRole("button", { name: "Rechercher" }).click();
  await page.getByTestId("choose-client").click();
  await expect(page.getByTestId("booking-client")).toContainText("Client E2E");
  await page.locator(`[data-testid="choose-service"][data-id="${HAIRCUT}"]`).click();
  await openDayWithSlots(page, 1);
  await expect(page.locator('input[name="clientName"]')).toHaveCount(0);
  await page.getByTestId("slot").last().click();
  await page.getByRole("button", { name: "Enregistrer le rendez-vous" }).click();
  await expect(page.getByRole("status")).toHaveText("Rendez-vous enregistré.");

  const card = await openVisit(page, phone.slice(1));
  await expect(card.getByTestId("confirmation")).toContainText("Confirmé par Karim");
  await expect(card.getByRole("link", { name: "Encaisser" })).toHaveCount(0);
  await expect(card.getByText("Annuler le RDV")).toHaveCount(0);
  await card.getByRole("button", { name: "Terminé" }).click();
  await expect(card.getByTestId("appointment-status")).toHaveText("Terminé");
  await card.getByRole("button", { name: "Annuler le statut" }).click();
  await expect(card.getByTestId("appointment-status")).toHaveText("Réservé");

  for (const path of ["/fr/staff/queue", "/fr/staff/clients/absent"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/fr\/login/);
  }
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
  await expect(page.getByTestId("barber-column").getByRole("heading", { name: "Mehdi", exact: true })).toHaveCount(1);
  await expect(page.getByTestId("barber-column").getByRole("heading", { name: "Karim", exact: true })).toHaveCount(1);
  await expect(page.getByTestId("barber-column").getByRole("heading", { name: "Yacine", exact: true })).toHaveCount(1);
  await page.getByRole("link", { name: "Semaine" }).click();
  await expect(page.getByTestId("week-day")).toHaveCount(7);
  await page.getByRole("link", { name: "Yacine", exact: true }).click();
  await expect(page.getByRole("region", { name: "Yacine" })).toBeVisible();
});

test("a barber taps a free time, and books it for a client with an account", async ({ page, browser }) => {
  const visitor = await browser.newPage();
  const phone = await newClient(visitor, "fr");
  await visitor.close();
  await signIn(page, "yacine@salon.test");
  await page.goto("/fr/staff?view=week");
  await page.getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/day=/);
  const free = page.getByTestId("week-day").filter({ has: page.getByTestId("free-time") }).last().getByTestId("free-time");
  const time = (await free.nth(8).innerText()).trim();
  await free.nth(8).click();
  await page.getByRole("searchbox").fill(phone);
  await page.getByRole("button", { name: "Rechercher" }).click();
  await page.getByTestId("choose-client").click();
  await page.locator(`[data-testid="choose-service"][data-id="${HAIRCUT}"]`).click();
  await expect(page.locator('input[name="startsAt"]:checked').locator("xpath=..")).toHaveText(time);
  await page.getByRole("button", { name: "Enregistrer le rendez-vous" }).click();
  await expect(page.getByRole("status")).toHaveText("Rendez-vous enregistré.");
  await expect(await openVisit(page, phone.slice(1))).toContainText(time);
});

test("clients cannot open the schedule", async ({ page }) => {
  await signIn(page, "0550000004");
  await page.goto("/fr/staff");
  await expect(page).toHaveURL(/\/fr\/login/);
});
