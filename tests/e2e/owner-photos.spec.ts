import path from "node:path";
import { expect, test } from "./fixtures";

const KARIM = "barber-20000000-0000-0000-0000-000000000002";
const PICTURE = path.join(__dirname, "../../src/assets/photos/tools.jpg");

test("the owner adds a barber's portrait, sees it on the site, then removes it", async ({ page }) => {
  test.slow();
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill("owner@salon.test");
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();

  await page.goto("/fr/owner/photos");
  const karim = page.getByTestId(`photo-${KARIM}`);
  await karim.locator('input[type="file"]').setInputFiles({ name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") });
  await expect(karim.getByRole("status")).toContainText("ne peut pas être lu");

  await karim.locator('input[type="file"]').setInputFiles(PICTURE);
  await expect(karim.getByRole("status")).toHaveText("Photo en ligne.", { timeout: 20_000 });
  await expect(karim.getByText("Votre photo")).toBeVisible();

  await page.goto("/fr");
  const card = page.getByTestId("home-barber-card").filter({ hasText: "Karim" });
  await card.scrollIntoViewIfNeeded();
  await expect(card.locator("img")).toHaveJSProperty("complete", true);
  expect(await card.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  await page.goto("/fr/owner/photos");
  await karim.getByRole("button", { name: "Retirer" }).click();
  await expect(karim.getByRole("button", { name: "Retirer" })).toHaveCount(0);
  await page.goto("/fr");
  await expect(card).toBeVisible();
  await expect(card.locator("img")).toHaveCount(0);
});
