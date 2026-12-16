import { expect, test } from "./fixtures";

// Runs in its own project, after every other spec: it changes the shop's currency and
// default language, which the other specs read.
test("the owner changes the currency and default language; prices and the start page follow", async ({ page, context }) => {
  test.slow();
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill("owner@salon.test");
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();

  const save = async (currency: string, language: string) => {
    await page.goto("/fr/owner/settings");
    await page.getByLabel("Devise").selectOption(currency);
    await page.getByLabel("Langue par défaut").selectOption(language);
    await page.getByRole("button", { name: "Enregistrer les réglages" }).click();
    await expect(page.getByRole("status")).toHaveText("Enregistré.");
  };

  try {
    await save("EUR", "ar");

    // Every price now shows in euros: owner services, the booking page and the home page.
    await page.goto("/fr/owner/services");
    await expect(page.getByText(/800,00\s€/).first()).toBeVisible();
    await page.goto("/fr/book");
    await expect(page.getByText(/€/).first()).toBeVisible();
    await page.goto("/fr");
    await expect(page.getByTestId("home-service-card").getByText(/€/).first()).toBeVisible();

    // A visitor without a language lands on the Arabic page.
    await context.clearCookies({ name: "NEXT_LOCALE" });
    const visitor = await page.context().browser()!.newPage();
    await visitor.goto("/");
    await expect(visitor).toHaveURL(/\/ar$/);
    await visitor.close();
  } finally {
    await save("DZD", "fr");
  }
  await page.goto("/fr/owner/services");
  await expect(page.getByText(/€/)).toHaveCount(0);
});
