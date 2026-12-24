import { expect, test, type Page } from "./fixtures";

async function signIn(page: Page, identifier: string, next = "") {
  await page.goto(`/fr/login${next && `?next=${encodeURIComponent(next)}`}`);
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
}

// The layout is not rendered again between two tabs, so each page must check the session itself.
for (const { who, from, tabs } of [
  { who: "karim@salon.test", from: "/fr/staff/queue", tabs: ["/fr/staff", "/fr/staff/clients"] },
  { who: "owner@salon.test", from: "/fr/owner/services", tabs: ["/fr/owner/photos", "/fr/owner/barbers"] },
]) {
  for (const tab of tabs) {
    test(`a session that ended leads from ${from} to the login page when opening ${tab}`, async ({ page }) => {
      await signIn(page, who);
      await expect(page.getByTestId("user-name")).toBeVisible();
      await page.goto(from);
      await page.context().clearCookies({ name: /auth-token/ });
      await page.locator(`nav a[href="${tab}"]`).click();
      await expect(page).toHaveURL(/\/fr\/login/);
      await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
    });
  }
}

test("a tampered return address after login leads to the home page", async ({ page }) => {
  await signIn(page, "karim@salon.test", "/fr/..//evil.example");
  await expect(page.getByTestId("user-name")).toBeVisible();
  await expect(page).toHaveURL(/\/fr$/);
});

test("the barbers and queue screens fit a phone, even with a long name and a deactivated barber", async ({ page }) => {
  await signIn(page, "owner@salon.test");
  await expect(page.getByTestId("user-name")).toBeVisible();
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), page.url()).toBe(0);
  await page.setViewportSize({ width: 360, height: 740 });

  await page.goto("/fr/owner/barbers");
  const name = `Abderrahmane-Mohammed El Hadj ${Date.now().toString(36)}`;
  await page.locator('input[name="displayName"]').fill(name);
  await page.locator('form:has(input[name="displayName"]) button[type="submit"]').click();
  const row = page.getByTestId("barber-row").filter({ hasText: name });
  await expect(row).toBeVisible();
  await page.goto("/fr/staff/queue");
  await expect(page.locator('select[name="barberId"]').last()).toContainText(name);
  await fits();

  await page.goto("/fr/owner/barbers");
  await row.getByRole("button", { name: "Désactiver" }).click();
  await expect(row.getByText("Inactif")).toBeVisible();
  await fits();
});
