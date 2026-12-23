import { expect, test, type Page } from "./fixtures";
import { openHeaderMenu } from "./helpers";

async function signIn(page: Page, identifier: string) {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("the owner adds a service in three languages", async ({ page }) => {
  const name = `Soin visage ${Date.now()}`;
  await signIn(page, "owner@salon.test");
  await openHeaderMenu(page);
  await page.getByRole("link", { name: "Gestion du salon" }).click();
  await page.getByRole("link", { name: "Services et prix" }).first().click();

  const form = page.locator("section", { hasText: "Ajouter un service" });
  await form.getByLabel("Nom (français)").fill(name);
  await form.getByLabel("Nom (arabe)").fill("علاج الوجه");
  await form.getByLabel("Nom (anglais)").fill("Facial");
  await form.getByLabel("Durée (minutes)").fill("45");
  await form.getByLabel("Prix (DZD)").fill("1 500");
  await form.getByRole("button", { name: "Ajouter" }).click();

  const row = page.getByTestId("service-row").filter({ hasText: name });
  await expect(row).toContainText("45 min");
  await expect(row).toContainText("1 500,00 DA".replace(/ /g, " "));

  await page.goto("/ar/owner/services");
  await expect(page.getByTestId("service-row").filter({ hasText: "علاج الوجه" }).first()).toBeVisible();
});

test("the owner sets a barber's hours with a lunch break", async ({ page }) => {
  await signIn(page, "owner@salon.test");
  await page.goto("/fr/owner/barbers");
  await page.getByRole("link", { name: "Karim" }).click();
  const monday = page.locator("form", { has: page.getByLabel("Lundi") });
  await monday.getByLabel("Lundi").fill("10:00-13:00, 14:00-18:00");
  await monday.getByRole("button", { name: "Enregistrer" }).click();
  await expect(monday.getByRole("status")).toHaveText("Enregistré.");
  await page.reload();
  await expect(page.getByLabel("Lundi")).toHaveValue("10:00-13:00, 14:00-18:00");
});

test("a barber cannot open the owner pages", async ({ page }) => {
  await signIn(page, "karim@salon.test");
  await page.goto("/fr/owner/services");
  await expect(page).toHaveURL(/\/fr\/login$/);
});
