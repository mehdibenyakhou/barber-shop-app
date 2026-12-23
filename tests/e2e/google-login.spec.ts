import { expect, test, type Page } from "./fixtures";
import { openHeaderMenu } from "./helpers";

const someone = () => {
  const id = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  return { sub: id, email: `g${id}@gmail.com`, name: "Amine Google" };
};
const phone = () => `06${Math.floor(Math.random() * 1e8).toString().padStart(8, "0")}`;

/** Clicks our button, then answers on the stand-in for Google's page. */
async function withGoogle(page: Page, who: ReturnType<typeof someone>, answer: "Allow" | "Cancel" = "Allow") {
  await page.getByTestId("google-button").click();
  for (const key of ["sub", "email", "name"] as const) await page.getByLabel(key).fill(who[key]);
  await page.getByRole("button", { name: answer }).click();
}

async function signOut(page: Page) {
  await openHeaderMenu(page);
  await page.locator("#header-menu").getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
}

test("a new client gives a phone number once, then Google is enough", async ({ page }) => {
  const who = someone();
  await page.goto(`/fr/signup?next=${encodeURIComponent("/fr/my-bookings")}`);
  await withGoogle(page, who);
  await expect(page.getByRole("heading", { name: "Terminer mon compte" })).toBeVisible();
  const form = page.getByTestId("google-signup");
  await expect(form.getByLabel("Nom complet")).toHaveValue(who.name);
  await form.getByLabel("Numéro de téléphone").fill(phone());
  await form.getByRole("button", { name: "Créer un compte" }).click();
  await expect(page).toHaveURL(/\/fr\/my-bookings$/);
  await expect(page.getByTestId("user-name")).toHaveText(who.name);

  await signOut(page);
  await page.goto("/fr/login");
  await withGoogle(page, who);
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.getByTestId("user-name")).toHaveText(who.name);
});

test("the owner links Google with the password, once", async ({ page }) => {
  const who = { ...someone(), email: "owner@salon.test" };
  await page.goto("/fr/login");
  await withGoogle(page, who);
  await expect(page.getByText("Un compte utilise déjà cet e-mail.")).toBeVisible();
  await expect(page.getByTestId("google-signup")).toBeHidden();
  const form = page.getByTestId("google-link");
  await form.getByLabel("Mot de passe").fill("mauvais-mot-de-passe");
  await form.getByRole("button", { name: "Relier et se connecter" }).click();
  await expect(form.getByRole("alert")).toHaveText("Identifiant ou mot de passe incorrect.");
  await form.getByLabel("Mot de passe").fill("Password123!");
  await form.getByRole("button", { name: "Relier et se connecter" }).click();
  await expect(page.getByTestId("user-name")).toHaveText("Mehdi (propriétaire)");

  await signOut(page);
  await page.goto("/fr/login");
  await withGoogle(page, who);
  await expect(page.getByTestId("user-name")).toHaveText("Mehdi (propriétaire)");
});

test("a phone number that already has an account leads to its password (Arabic)", async ({ page }) => {
  const who = someone();
  await page.goto("/ar/login");
  await withGoogle(page, who);
  const signup = page.getByTestId("google-signup");
  await signup.locator('input[name="phone"]').fill("0550000004");
  await signup.locator('button[type="submit"]').click();
  await expect(signup.getByRole("alert")).toContainText("هذا الرقم لديه حساب");
  await page.locator("summary").click();
  const link = page.getByTestId("google-link");
  await link.locator('input[name="identifier"]').fill("0550000004");
  await link.locator('input[name="password"]').fill("Password123!");
  await link.locator('button[type="submit"]').click();
  await expect(page.getByTestId("user-name")).toHaveText("Client Test");
});

test("cancelling, a forged answer and a missing Google step all come back to the login page", async ({ page }) => {
  await page.goto("/fr/login");
  await withGoogle(page, someone(), "Cancel");
  await expect(page.getByText("Connexion avec Google annulée.")).toBeVisible();

  await page.goto("/api/auth/google/callback?code=stolen&state=forged");
  await expect(page.getByText("La connexion avec Google a expiré. Réessayez.")).toBeVisible();

  await page.goto("/fr/google");
  await expect(page).toHaveURL(/\/fr\/login\?error=google_expired$/);
  await expect(page.getByTestId("user-name")).toHaveCount(0);
});

test("inside Instagram, the page says to open a real browser", async ({ browser }) => {
  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 380.0",
  });
  const page = await context.newPage();
  await page.goto("/fr/login");
  await expect(page.getByText("ouvrez cette page dans Chrome ou Safari")).toBeVisible();
  await expect(page.getByTestId("google-button")).toHaveCount(0);
  await context.close();
});

test("the home page links to the privacy page", async ({ page }) => {
  await page.goto("/fr");
  await page.getByRole("link", { name: "Confidentialité" }).click();
  await expect(page.getByRole("heading", { name: "Si vous utilisez Google" })).toBeVisible();
});
