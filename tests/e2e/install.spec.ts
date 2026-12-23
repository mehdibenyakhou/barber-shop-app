import { devices } from "@playwright/test";
import { expect, test, type Page } from "./fixtures";
import { confirmedClient } from "./helpers";

const block = (page: Page) => page.getByTestId("add-to-home-screen");

test("each language has a manifest the phone can install", async ({ page, request }) => {
  for (const locale of ["fr", "ar"]) {
    await page.goto(`/${locale}`);
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBe(`/${locale}/manifest.webmanifest`);
    const response = await request.get(href!);
    expect(response.headers()["content-type"]).toContain("application/manifest+json");
    const manifest = await response.json();
    expect(manifest).toMatchObject({ id: "/", start_url: `/${locale}`, display: "standalone" });
    for (const icon of manifest.icons) expect((await request.get(icon.src)).headers()["content-type"]).toBe("image/png");
  }
  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect((await request.get(appleIcon!)).ok()).toBe(true);
});

test("Android: the button opens the browser's install dialog", async ({ page }) => {
  // The browser's event is simulated on the first page: it must still work on the card, pages later.
  await confirmedClient(page, "fr");
  await page.goto("/fr/my-bookings");
  await page.evaluate(() => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {
        window.dispatchEvent(new Event("appinstalled"));
        return { outcome: "accepted" };
      },
    });
    window.dispatchEvent(event);
  });
  await page.getByTestId("header-menu-button").click();
  await page.locator("#header-menu").getByRole("link", { name: "Ma carte de fidélité" }).click();
  await block(page).getByRole("button", { name: "Ajouter à l'écran d'accueil" }).click();
  await expect(page.getByText("L'icône du salon est sur votre écran d'accueil")).toBeVisible();
  await expect(block(page)).toHaveCount(0);
});

test("Android without the install dialog: the button shows the steps", async ({ page }) => {
  await confirmedClient(page, "fr");
  await page.goto("/fr/loyalty");
  await expect(page.getByText("menu ⋮")).toBeHidden();
  await block(page).getByRole("button").click();
  await expect(page.getByText("menu ⋮")).toBeVisible();
});

test.describe("iPhone", () => {
  test.use({ userAgent: devices["iPhone 15"].userAgent });

  test("the button shows Safari's steps, in Arabic too", async ({ page }) => {
    await confirmedClient(page, "ar");
    await page.goto("/ar/loyalty");
    await block(page).getByRole("button", { name: "أضف إلى الشاشة الرئيسية" }).click();
    await expect(block(page).getByRole("listitem")).toHaveCount(3);
    await expect(block(page).getByText("زر المشاركة")).toBeVisible();
  });
});
