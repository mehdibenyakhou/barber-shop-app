import { expect, test, type Page } from "./fixtures";
import { openHeaderMenu } from "./helpers";

const someone = () => {
  const id = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  return { sub: id, email: `g${id}@gmail.com`, name: "Amine Google" };
};

/** Clicks our button, then answers on the stand-in for Google's page. */
async function withGoogle(page: Page, who: ReturnType<typeof someone> & { hd?: string }, answer: "Allow" | "Cancel" = "Allow") {
  await page.getByTestId("google-button").click();
  for (const key of ["sub", "email", "name", "hd"] as const) await page.getByLabel(key).fill(who[key] ?? "");
  await page.getByRole("button", { name: answer }).click();
}

async function signOut(page: Page) {
  await openHeaderMenu(page);
  await page.locator("#header-menu").getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
}

/** A normal account, then signed out. */
async function normalAccount(page: Page, identifier: string) {
  await page.goto("/fr/signup");
  await page.getByLabel("Nom complet").fill("Compte normal");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await expect(page.getByTestId("user-name")).toHaveText("Compte normal");
  await signOut(page);
}

async function signInWithPassword(page: Page, identifier: string, password: string) {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

test("a new client is in right after Google, with nothing to fill in", async ({ page }) => {
  const who = someone();
  await page.goto(`/fr/signup?next=${encodeURIComponent("/fr/my-bookings")}`);
  await withGoogle(page, who);
  await expect(page).toHaveURL(/\/fr\/my-bookings$/);
  await expect(page.getByTestId("user-name")).toHaveText(who.name);

  await signOut(page);
  await page.goto("/fr/login");
  await withGoogle(page, who);
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.getByTestId("user-name")).toHaveText(who.name);
});

test("a Gmail account made with a password opens with Google, and can get a new password", async ({ page }) => {
  const who = someone();
  await normalAccount(page, who.email);
  await page.goto("/fr/login");
  await withGoogle(page, who);
  await expect(page.getByText("nous avons désactivé son ancien mot de passe")).toBeVisible();
  await page.getByText("Choisir un nouveau mot de passe").click();
  const form = page.getByTestId("google-password");
  await form.getByLabel("Nouveau mot de passe").fill("Nouveau-Passe-1");
  await form.getByRole("button", { name: "Enregistrer et continuer" }).click();
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.getByTestId("user-name")).toHaveText("Compte normal");

  await signOut(page);
  await signInWithPassword(page, who.email, "Password123!");
  await expect(page.getByText("Identifiant ou mot de passe incorrect.")).toBeVisible();
  await signInWithPassword(page, who.email, "Nouveau-Passe-1");
  await expect(page.getByTestId("user-name")).toHaveText("Compte normal");
});

test("the new password is optional", async ({ page }) => {
  const who = someone();
  await normalAccount(page, who.email);
  await page.goto("/fr/login");
  await withGoogle(page, who);
  await page.getByRole("link", { name: "Continuer", exact: true }).click();
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.getByTestId("user-name")).toHaveText("Compte normal");
});

test("an address Google does not run asks for the account's password, once", async ({ page }) => {
  const who = { ...someone(), email: "owner@salon.test" };
  await page.goto("/fr/login");
  await withGoogle(page, who);
  await expect(page.getByText("Un compte utilise déjà cet e-mail.")).toBeVisible();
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

test("staff whose mailbox Google runs are in right away (Arabic)", async ({ page }) => {
  await page.goto("/ar/login");
  await withGoogle(page, { ...someone(), email: "karim@salon.test", hd: "salon.test" });
  await expect(page).toHaveURL(/\/ar$/);
  await expect(page.getByTestId("user-name")).toBeVisible();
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
