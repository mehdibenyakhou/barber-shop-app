import { expect, test } from "./fixtures";
import { chooseService, HAIRCUT, newClient, openDayWithSlots } from "./helpers";

test("a client's booking reaches the barber's bell live, without reloading", async ({ page, browser }) => {
  // The barber keeps the schedule open.
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill("yacine@salon.test");
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
  await page.goto("/fr/staff");
  await page.waitForLoadState("networkidle");
  const bell = page.getByTestId("notification-bell");
  await expect(bell).toBeVisible();
  const unread = async () => Number((await page.getByTestId("notification-count").textContent({ timeout: 500 }).catch(() => "0")) || 0);
  const before = await unread();

  // Meanwhile a client books with that barber on another device.
  const clientContext = await browser.newContext();
  const client = await clientContext.newPage();
  await newClient(client, "fr");
  await client.goto("/fr/book");
  await chooseService(client, HAIRCUT);
  await client.getByTestId("choose-barber").filter({ hasText: "Yacine" }).click();
  await openDayWithSlots(client);
  await client.getByTestId("slot").first().click();
  await expect(client.getByTestId("confirmation")).toContainText("Rendez-vous confirmé");
  await clientContext.close();

  await expect.poll(unread, { timeout: 5_000 }).toBeGreaterThan(before);
  await bell.click();
  await expect(page.getByTestId("notification").first()).toContainText("Nouveau rendez-vous : Client E2E, Coupe");
  await page.getByRole("button", { name: "Tout marquer comme lu" }).click();
  await expect(page.getByTestId("notification-count")).toHaveCount(0);
});

test("visitors see no bell", async ({ page }) => {
  await page.goto("/fr/login");
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  await expect(page.getByTestId("notification-bell")).toHaveCount(0);
});
