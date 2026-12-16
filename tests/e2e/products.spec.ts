import { expect, test, type Page } from "./fixtures";

async function signIn(page: Page, identifier: string) {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("the owner adds a product, gets a low-stock alert, records a delivery and can't overdraw", async ({ page }) => {
  const name = `Cire mate ${Date.now()}`;
  await signIn(page, "owner@salon.test");
  await page.goto("/fr/owner/products");
  await page.waitForLoadState("networkidle");

  const form = page.locator("section", { hasText: "Ajouter un produit" });
  await form.getByLabel("Nom du produit").fill(name);
  await form.getByLabel("Prix d'achat (DZD)").fill("400");
  await form.getByLabel("Prix de vente (DZD)").fill("750");
  await form.getByLabel("Seuil d'alerte (unités)").fill("5");
  await form.getByLabel("Quantité en stock aujourd'hui").fill("4");
  await form.getByRole("button", { name: "Ajouter" }).click();

  const row = page.getByTestId("product-row").filter({ hasText: name });
  await expect(row.getByTestId("quantity")).toHaveText("4 en stock · stock bas");
  await expect(page.getByTestId("low-stock-alert")).toContainText(name);

  await row.getByText("Mouvement de stock").click();
  await row.getByLabel("Unités (+ ou −)").fill("6");
  await row.getByRole("button", { name: "Enregistrer le mouvement" }).click();
  await expect(row.getByTestId("quantity")).toHaveText("10 en stock");
  await expect(row.getByTestId("movement").first()).toContainText("+6");

  await row.getByLabel("Type").selectOption("adjustment");
  await row.getByLabel("Unités (+ ou −)").fill("-11");
  await row.getByRole("button", { name: "Enregistrer le mouvement" }).click();
  await expect(row.getByRole("status")).toContainText("ne peut pas passer sous zéro");
  await expect(row.getByTestId("quantity")).toHaveText("10 en stock");
});

test("a barber cannot open the products page", async ({ page }) => {
  await signIn(page, "karim@salon.test");
  await page.goto("/fr/owner/products");
  await expect(page).toHaveURL(/\/fr\/login/);
});
