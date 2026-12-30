import { expect, test, type Page } from "./fixtures";

async function signIn(page: Page, identifier: string, locale = "fr") {
  await page.goto(`/${locale}/login`);
  await page.locator('input[name="identifier"]').fill(identifier);
  await page.locator('input[name="password"]').fill("Password123!");
  await page.locator('main button[type="submit"]').first().click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("the owner changes the period, and the page fits a phone in Arabic", async ({ page }) => {
  await signIn(page, "owner@salon.test", "ar");
  await page.setViewportSize({ width: 360, height: 740 });
  for (const query of ["", "?period=year", "?from=2026-01-05&to=2026-02-10"]) {
    await page.goto(`/ar/owner/reports${query}`);
    await expect(page.getByTestId("tile-revenue")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), query).toBe(0);
  }
  await page.goto("/fr/owner/reports?period=year&day=2026-06-01");
  await expect(page.getByTestId("report-period")).toHaveText("2026");
  await page.getByRole("link", { name: "Période précédente" }).click();
  await expect(page.getByTestId("report-period")).toHaveText("2025");
  await expect(page.getByTestId("tile-average")).toContainText("–");
});

test("a barber opens neither the reports nor their export", async ({ page }) => {
  await signIn(page, "karim@salon.test");
  await page.goto("/fr/owner/reports");
  await expect(page).toHaveURL(/\/fr\/login/);
  const response = await page.request.get("/api/reports?table=sales&from=2026-01-01&to=2026-12-31&lang=fr", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
});
