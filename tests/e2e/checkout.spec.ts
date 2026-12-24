import { expect, test, type Page } from "./fixtures";
import { HAIRCUT } from "./helpers";

async function signIn(page: Page, identifier: string) {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("the owner checks out a walk-in visit with a product and a tip", async ({ page }) => {
  const client = `Caisse ${Date.now().toString(36)}`;
  await signIn(page, "owner@salon.test");

  // A walk-in started now gives a visit in today's schedule.
  await page.goto("/fr/staff/queue");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nom du client").fill(client);
  await page.getByLabel("Prestation").selectOption(HAIRCUT);
  await page.getByRole("button", { name: "Ajouter à la file" }).click();
  const row = page.getByTestId("walk-in").filter({ hasText: client });
  await row.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByRole("status")).toContainText("Visite commencée");

  await page.goto("/fr/staff");
  await page.waitForLoadState("networkidle");
  const visit = page.getByTestId("appointment").filter({ hasText: client });
  await visit.getByRole("link", { name: "Encaisser" }).click();

  await expect(page.getByRole("heading", { name: "Encaisser la visite" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByText("Carte (terminal)").click();
  await page.getByLabel("Pourboire (DZD, facultatif)").fill("200");
  await page.getByLabel("Quantité de Gel coiffant").fill("1");
  await expect(page.getByTestId("to-collect")).toContainText(/\d[\d\s  ]*DA/);

  await page.getByRole("button", { name: "Enregistrer le paiement" }).click();
  await expect(page.getByRole("status")).toHaveText("Paiement enregistré, visite terminée.");
  const paid = page.getByTestId("appointment").filter({ hasText: client });
  await expect(paid.getByTestId("appointment-status")).toHaveText("Terminé");
  await expect(paid.getByTestId("paid")).toBeVisible();
  await expect(paid.getByRole("link", { name: "Encaisser" })).toHaveCount(0);
});
