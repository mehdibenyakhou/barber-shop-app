import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "./fixtures";
import { HAIRCUT, openVisit } from "./helpers";

async function signIn(page: Page, identifier: string, locale = "fr") {
  await page.goto(`/${locale}/login`);
  await page.locator('input[name="identifier"]').fill(identifier);
  await page.locator('input[name="password"]').fill("Password123!");
  await page.locator('main button[type="submit"]').first().click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("a payment shows in the reports of the day and in the Excel export", async ({ page }) => {
  const client = `Rapport ${Date.now().toString(36)}`;
  await signIn(page, "owner@salon.test");
  await page.goto("/fr/staff/queue");
  await page.getByLabel("Nom du client").fill(client);
  await page.getByLabel("Prestation").selectOption(HAIRCUT);
  await page.getByRole("button", { name: "Ajouter à la file" }).click();
  await page.getByTestId("walk-in").filter({ hasText: client }).getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByRole("status")).toContainText("Visite commencée");
  await page.goto("/fr/staff");
  await (await openVisit(page, client)).getByRole("link", { name: "Encaisser" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByText("Carte (terminal)").click();
  // Far above the other tests, so this client is among the best ones of the day.
  await page.getByLabel("Prestation (DZD)").fill("98765");
  await page.getByRole("button", { name: "Enregistrer le paiement" }).click();
  await expect(page.getByRole("status")).toHaveText("Paiement enregistré, visite terminée.");

  await page.goto("/fr/owner/reports?period=today");
  await expect(page.getByTestId("report-clients").getByRole("row").filter({ hasText: client })).toContainText(/98\s765/);
  await expect(page.getByTestId("report-methods")).toContainText("Carte (terminal)");
  await expect(page.getByTestId("report-services")).toContainText("Coupe");

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Exporter toutes les ventes" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^sales-\d{4}-\d\d-\d\d-\d{4}-\d\d-\d\d\.csv$/);
  const line = (await readFile(await file.path(), "utf8")).split("\r\n").find((l) => l.includes(client));
  expect(line).toContain(";98765,00;");
});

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
