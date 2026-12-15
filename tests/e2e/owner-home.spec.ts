import { expect, test } from "./fixtures";

test("the owner edits the home page and chooses the services it shows", async ({ page }) => {
  test.slow(); // several page loads, including the 3D home page
  const eyebrow = `Salon ${Date.now()}`;
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill("owner@salon.test");
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();

  await page.goto("/fr/owner/home");
  const fr = page.getByTestId("home-fr");
  await fr.getByLabel("Petit titre").fill(eyebrow);
  await page.getByRole("button", { name: "Enregistrer l'accueil" }).click();
  await expect(page.getByRole("status")).toHaveText("Accueil enregistré.");

  // Hide the seed "Coupe + barbe" service from the home page.
  const row = page.getByTestId("home-service").filter({ hasText: /^Coupe \+ barbe/ });
  await row.getByRole("button", { name: "Masquer" }).click();
  await expect(page.getByRole("status")).toHaveText("Services de l'accueil mis à jour.");

  await page.goto("/fr");
  await expect(page.getByText(eyebrow)).toBeVisible();
  const cards = page.getByTestId("home-service-card");
  await expect(cards.filter({ has: page.getByText("Coupe", { exact: true }) })).toBeVisible();
  await expect(cards.filter({ hasText: "Coupe + barbe" })).toHaveCount(0);

  // Put everything back for the other tests.
  await page.goto("/fr/owner/home");
  await page.getByTestId("home-fr").getByLabel("Petit titre").fill("");
  await page.getByRole("button", { name: "Enregistrer l'accueil" }).click();
  await expect(page.getByRole("status")).toHaveText("Accueil enregistré.");
  await page.getByTestId("home-service").filter({ hasText: /^Coupe \+ barbe/ }).getByRole("button", { name: "Afficher" }).click();
  await expect(page.getByRole("status")).toHaveText("Services de l'accueil mis à jour.");
});
