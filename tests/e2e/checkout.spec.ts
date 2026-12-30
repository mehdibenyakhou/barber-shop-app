import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "./fixtures";
import { HAIRCUT, openVisit } from "./helpers";

async function signIn(page: Page, identifier: string) {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
}

test("the owner checks out a walk-in visit with a product and a tip, and finds the sale in the reports", async ({ page }) => {
  const client = `Caisse ${Date.now().toString(36)}`;
  await signIn(page, "owner@salon.test");

  // A walk-in started now gives a visit in today's schedule.
  await page.goto("/fr/staff/queue");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nom du client").fill(client);
  await page.getByLabel("Prestation").selectOption(HAIRCUT);
  await page.getByRole("button", { name: "Ajouter à la file" }).click();
  const row = page.getByTestId("walk-in").filter({ hasText: client });
  await row.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByRole("status")).toContainText("Visite commencée");

  await page.goto("/fr/staff");
  await page.waitForLoadState("networkidle");
  const visit = await openVisit(page, client);
  await visit.getByRole("link", { name: "Encaisser" }).click();

  await expect(page.getByRole("heading", { name: "Encaisser la visite" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByText("Carte (terminal)").click();
  // Far above the other tests: this client is among the best ones of the day in the reports.
  await page.getByLabel("Prestation (DZD)").fill("98765");
  await page.getByLabel("Pourboire (DZD, facultatif)").fill("200");
  await page.getByLabel("Quantité de Gel coiffant").fill("1");
  await expect(page.getByTestId("to-collect")).toContainText(/\d[\d\s  ]*DA/);

  await page.getByRole("button", { name: "Enregistrer le paiement" }).click();
  await expect(page.getByRole("status")).toHaveText("Paiement enregistré, visite terminée.");
  const paid = await openVisit(page, client);
  await expect(paid.getByTestId("appointment-status")).toHaveText("Terminé");
  await expect(paid.getByTestId("paid")).toBeVisible();
  await expect(paid.getByRole("link", { name: "Encaisser" })).toHaveCount(0);

  // The sale is in the reports of the day (98 765 DA and a gel at 700 DA), and in the Excel export.
  await page.goto("/fr/owner/reports?period=today");
  await expect(page.getByTestId("report-clients").getByRole("row").filter({ hasText: client })).toContainText(/99\s465/);
  await expect(page.getByTestId("report-methods")).toContainText("Carte (terminal)");
  await expect(page.getByTestId("report-products")).toContainText("Gel coiffant");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Exporter toutes les ventes" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^sales-\d{4}-\d\d-\d\d-\d{4}-\d\d-\d\d\.csv$/);
  const line = (await readFile(await file.path(), "utf8")).split("\r\n").find((l) => l.includes(client));
  expect(line).toContain("1 x Gel coiffant;Carte (terminal);98765,00;700,00;99465,00;200,00");
});
