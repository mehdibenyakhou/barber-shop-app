import { expect, test, type Page } from "./fixtures";
import { newClient } from "./helpers";

/** Gives the page its own address, as Vercel would. This machine's own address is never counted. */
async function comeFrom(page: Page, address: string) {
  await page.route("**/*", (route) =>
    route.request().method() === "POST" && new URL(route.request().url()).port === "3000"
      ? route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": address } })
      : route.fallback(),
  );
}
const part = () => Math.floor(Math.random() * 65_536).toString(16);
const someAddress = () => `2001:db8:${part()}:${part()}::1`;

async function login(page: Page, identifier: string, password: string) {
  await page.locator('input[name="identifier"]').fill(identifier);
  await page.locator('input[name="password"]').fill(password);
  const answer = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/login"));
  await page.locator('button[type="submit"]').click();
  await answer;
}

test("after 8 wrong passwords the visitor must wait, even with the right one; others can log in", async ({ page, browser }) => {
  await comeFrom(page, someAddress());
  await page.goto("/fr/login");
  const alert = page.getByRole("main").getByRole("alert");
  for (let i = 0; i < 8; i++) {
    await login(page, "0550000004", `faux-${i}`);
    await expect(alert).toHaveText("Identifiant ou mot de passe incorrect.");
    await expect(page.locator('button[type="submit"]')).toBeEnabled();
  }
  await login(page, "0550000004", "Password123!");
  await expect(alert).toContainText("Trop d'essais.");

  const other = await browser.newPage();
  await comeFrom(other, someAddress());
  await other.goto("/fr/login");
  await other.waitForLoadState("networkidle");
  await login(other, "0550000004", "Password123!");
  await expect(other.getByTestId("user-name")).toHaveText("Client Test");
  await other.close();
});

test("the owner gives a client a new password; a barber cannot", async ({ page, browser }) => {
  const client = await browser.newPage();
  const phone = await newClient(client, "fr");

  await page.goto("/fr/login");
  await login(page, "owner@salon.test", "Password123!");
  await expect(page.getByTestId("user-name")).toBeVisible();
  await page.goto(`/fr/staff/clients?q=${encodeURIComponent(phone)}`);
  await page.getByRole("link", { name: /Client E2E/ }).click();
  await page.getByLabel("Nouveau mot de passe").fill("Nouveau-456!");
  await page.getByRole("button", { name: "Réinitialiser le mot de passe" }).click();
  await expect(page.getByRole("status")).toHaveText("Mot de passe modifié.");
  const file = page.url().replace(/\?.*$/, "");

  const again = await browser.newPage();
  await again.goto("/fr/login");
  await again.waitForLoadState("networkidle");
  await login(again, phone, "Password123!");
  await expect(again.getByRole("main").getByRole("alert")).toHaveText("Identifiant ou mot de passe incorrect.");
  await login(again, phone, "Nouveau-456!");
  await expect(again.getByTestId("user-name")).toHaveText("Client E2E");

  const barber = await browser.newPage();
  await barber.goto("/fr/login");
  await barber.waitForLoadState("networkidle");
  await login(barber, "karim@salon.test", "Password123!");
  await expect(barber.getByTestId("user-name")).toBeVisible();
  await barber.goto(file);
  await expect(barber.getByRole("heading", { name: "Client E2E" })).toBeVisible();
  await expect(barber.getByLabel("Nouveau mot de passe")).toHaveCount(0);
  await Promise.all([client, again, barber].map((p) => p.close()));
});
