import { expect, test } from "./fixtures";
import { openHeaderMenu } from "./helpers";

// Uses the seed data from supabase/seed.sql (password: Password123!).

test("a client signs in with a local phone number", async ({ page }) => {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill("0550 00 00 04");
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.getByTestId("user-name")).toHaveText("Client Test");

  await openHeaderMenu(page);
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
});

test("the owner signs in with an email", async ({ page }) => {
  await page.goto("/en/login");
  await page.getByLabel("Email or phone number").fill("owner@salon.test");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("user-name")).toHaveText("Mehdi (propriétaire)");
});

test("a wrong password shows an error", async ({ page }) => {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill("0550000004");
  await page.getByLabel("Mot de passe").fill("mauvais-mot-de-passe");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Identifiant ou mot de passe incorrect.")).toBeVisible();
});

test("a new client signs up with a phone number only (Arabic)", async ({ page }) => {
  const digits = Math.floor(Math.random() * 1e8).toString().padStart(8, "0");
  await page.goto("/ar/signup");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByLabel("الاسم الكامل").fill("عميل جديد");
  await page.getByLabel("البريد الإلكتروني أو رقم الهاتف").fill(`06${digits}`);
  await page.getByLabel("كلمة المرور").fill("Password123!");
  await page.getByRole("button", { name: "إنشاء حساب" }).click();
  await expect(page.getByTestId("user-name")).toHaveText("عميل جديد");
});

for (const [path, label, show] of [
  ["/fr/login", "Mot de passe", "Afficher le mot de passe"],
  ["/ar/signup", "كلمة المرور", "إظهار كلمة المرور"],
] as const) {
  test(`the password can be shown and hidden again (${path})`, async ({ page }) => {
    await page.goto(path);
    const password = page.getByLabel(label);
    const toggle = page.getByRole("button", { name: show });
    await password.fill("Password123!");
    await expect(password).toHaveAttribute("type", "password");

    // The first click can land before the page is interactive.
    await expect(async () => {
      if ((await toggle.getAttribute("aria-pressed")) === "false") await toggle.click();
      await expect(password).toHaveAttribute("type", "text", { timeout: 500 });
    }).toPass();
    await expect(password).toHaveValue("Password123!");

    await toggle.click();
    await expect(password).toHaveAttribute("type", "password");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
  });
}
