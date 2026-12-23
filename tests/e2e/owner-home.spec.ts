import { expect, test } from "./fixtures";

test("the owner edits the home page and chooses the services it shows", async ({ page }) => {
  test.slow(); // several page loads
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

test("contact details, barber profiles and reviews appear on the site once filled in", async ({ page }) => {
  test.slow();
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill("owner@salon.test");
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();

  const fill = async (values: Record<string, string>) => {
    await page.goto("/fr/owner/home");
    for (const [name, value] of Object.entries(values)) await page.locator(`[name="${name}"]`).fill(value);
    await page.getByRole("button", { name: "Enregistrer l'accueil" }).click();
    await expect(page.getByRole("status")).toHaveText("Accueil enregistré.");
  };
  const karim = "barber.20000000-0000-0000-0000-000000000002";
  const values = {
    "contact.address": "12 rue de l'Essai, Alger",
    "contact.phone": "0555 12 34 56",
    "contact.instagram": "https://instagram.com/essai",
    [`${karim}.fr`]: "Dégradés",
    [`${karim}.since`]: "2010",
    "review.0.name": "Client d'essai",
    "review.0.text": "Avis d'essai",
    "review.0.rating": "4",
  };

  // Nothing is made up: no review, no section.
  await page.goto("/fr");
  await expect(page.getByTestId("home-review")).toHaveCount(0);
  try {
    await fill(values);
    await page.goto("/fr");
    await expect(page.getByTestId("home-review")).toContainText("Avis d'essai");
    await expect(page.getByRole("img", { name: "4 sur 5" })).toBeVisible();
    const card = page.getByTestId("home-barber-card").filter({ hasText: "Karim" });
    await expect(card).toContainText("Dégradés");
    await expect(card).toContainText("ans de métier");
    const footer = page.getByRole("contentinfo");
    await expect(footer).toContainText("12 rue de l'Essai, Alger");
    await expect(footer.getByRole("link", { name: "0555 12 34 56" })).toHaveAttribute("href", "tel:0555123456");
    await expect(footer.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://instagram.com/essai");
  } finally {
    await fill(Object.fromEntries(Object.keys(values).map((k) => [k, ""])));
  }
  await page.goto("/fr");
  await expect(page.getByTestId("home-review")).toHaveCount(0);
});
