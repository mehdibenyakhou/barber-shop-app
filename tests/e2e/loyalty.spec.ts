import { expect, test, type Page } from "./fixtures";
import { HAIRCUT, openHeaderMenu } from "./helpers";

async function signIn(page: Page, identifier: string) {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("a paid visit puts a stamp on the client's card", async ({ page, browser }) => {
  test.slow();
  // A new client opens their empty card.
  const phone = `07${Math.floor(Math.random() * 1e8).toString().padStart(8, "0")}`;
  const name = `Fidèle ${Date.now().toString(36)}`;
  await page.goto("/fr/signup");
  await page.locator('input[name="fullName"]').fill(name);
  await page.locator('input[name="identifier"]').fill(phone);
  await page.locator('input[name="password"]').fill("Password123!");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByTestId("user-name")).toBeVisible({ timeout: 15_000 });
  await openHeaderMenu(page);
  await page.getByRole("link", { name: "Ma carte de fidélité" }).click();
  // The card waits for the shop to confirm the number.
  await expect(page.getByTestId("phone-notice")).toContainText("Numéro à confirmer");
  await expect(page.getByTestId("stamp-count")).toHaveCount(0);

  // They walk in with the same phone number; the owner starts and checks out the visit.
  const staffContext = await browser.newContext();
  const staff = await staffContext.newPage();
  await signIn(staff, "owner@salon.test");
  await staff.goto("/fr/staff/queue");
  await staff.waitForLoadState("networkidle");
  await staff.getByLabel("Nom du client").fill(name);
  await staff.getByLabel("Téléphone (facultatif)").fill(phone);
  await staff.getByLabel("Prestation").selectOption(HAIRCUT);
  await staff.getByRole("button", { name: "Ajouter à la file" }).click();
  await staff.getByTestId("walk-in").filter({ hasText: name }).getByRole("button", { name: "Commencer" }).click();
  await expect(staff.getByRole("status")).toContainText("Visite commencée");
  await staff.goto("/fr/staff");
  await staff.waitForLoadState("networkidle");
  await staff.getByTestId("appointment").filter({ hasText: name }).getByRole("link", { name: "Encaisser" }).click();
  await expect(staff.getByTestId("checkout-loyalty")).toContainText("0 tampons sur 10");
  await expect(staff.getByTestId("checkout-phone")).toContainText("Numéro du compte à confirmer");
  await staff.waitForLoadState("networkidle");
  await staff.getByRole("button", { name: "Enregistrer le paiement" }).click();
  await expect(staff.getByRole("status")).toHaveText("Paiement enregistré, visite terminée.");
  await page.goto("/fr/loyalty");
  await expect(page.getByTestId("phone-notice")).toBeVisible();

  // The owner confirms the number on the client's file.
  await staff.goto(`/fr/staff/clients?q=${phone}`);
  await staff.getByRole("link", { name }).click();
  await expect(staff.getByTestId("staff-phone-check")).toContainText("Numéro du compte à confirmer");
  await staff.waitForLoadState("networkidle");
  await staff.getByRole("button", { name: "Confirmer le numéro" }).click();
  await expect(staff.getByRole("status")).toHaveText("Numéro confirmé. Le client voit maintenant sa carte.");
  await expect(staff.getByRole("button", { name: "Annuler la confirmation" })).toBeVisible();
  await staffContext.close();

  await page.goto("/fr/loyalty");
  await expect(page.getByTestId("stamp-count")).toHaveText("1/10");
  // No wallet keys in tests: no dead buttons.
  await expect(page.getByText("Google Wallet")).toHaveCount(0);
  await expect(page.getByTestId("loyalty-status")).toContainText("Encore 9 tampons");
  await page.goto("/ar/loyalty");
  await expect(page.getByTestId("reward")).toHaveText("قصة شعر مجانية");
});

test("the staff open the absent clients list", async ({ page }) => {
  await signIn(page, "karim@salon.test");
  await page.goto("/fr/staff/clients");
  await page.getByRole("link", { name: "Clients absents" }).click();
  await expect(page.getByRole("heading", { name: "Clients absents" })).toBeVisible();
  await expect(page.getByText("plus de 30 jours")).toBeVisible();
});

test("the reward fields suggest a text in each language", async ({ page }) => {
  await signIn(page, "owner@salon.test");
  await page.goto("/fr/owner/settings");
  await expect(page.getByLabel("Récompense (français)")).toHaveAttribute("placeholder", "Une coupe offerte");
  await expect(page.getByLabel("Récompense (arabe)")).toHaveAttribute("placeholder", "قصة شعر مجانية");
  await expect(page.getByLabel("Récompense (anglais)")).toHaveAttribute("placeholder", "A free haircut");
});
