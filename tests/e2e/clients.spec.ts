import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, identifier: string) {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("a barber finds a client by phone and writes a note", async ({ page }) => {
  const note = `Coupe courte, dégradé ${Date.now()}`;
  await signIn(page, "karim@salon.test");
  await page.goto("/fr/staff");
  // A click before hydration inside the staff area is lost by the router (Next.js 16.5); wait for it.
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "Clients" }).click();
  await page.getByRole("searchbox").fill("0550 00 00 04");
  await page.getByRole("button", { name: "Rechercher" }).click();
  await expect(page).toHaveURL(/q=0550/);
  await page.getByRole("link", { name: /Client Test/ }).click();

  await expect(page.getByRole("heading", { name: "Client Test" })).toBeVisible();
  await expect(page.getByText("a un compte en ligne")).toBeVisible();
  await page.getByLabel("Nouvelle note (visible par l'équipe seulement)").fill(note);
  await page.getByRole("button", { name: "Ajouter la note" }).click();
  await expect(page.getByRole("status")).toHaveText("Note ajoutée.");
  const added = page.getByTestId("note").filter({ hasText: note });
  await expect(added).toContainText("Karim");

  await added.getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("status")).toHaveText("Note supprimée.");
  await expect(page.getByTestId("note").filter({ hasText: note })).toHaveCount(0);
});

test("clients cannot open client files", async ({ page }) => {
  await signIn(page, "0550000004");
  await page.goto("/fr/staff/clients");
  await expect(page).toHaveURL(/\/fr\/login/);
});
