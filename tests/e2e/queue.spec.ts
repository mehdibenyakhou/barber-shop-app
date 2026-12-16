import { expect, test } from "./fixtures";

test("staff add walk-ins, see the estimated wait, start one and remove another", async ({ page }) => {
  const stamp = Date.now().toString(36);
  const first = `Passant ${stamp}`;
  const second = `Pressé ${stamp}`;

  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill("owner@salon.test");
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();

  await page.goto("/fr/staff");
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "File d'attente" }).click();
  await expect(page.getByRole("heading", { name: "File d'attente", level: 1 })).toBeVisible();

  for (const name of [first, second]) {
    await page.getByLabel("Nom du client").fill(name);
    await page.getByLabel("Prestation").selectOption({ index: 0 });
    await page.getByRole("button", { name: "Ajouter à la file" }).click();
    await expect(page.getByRole("status")).toHaveText("Client ajouté à la file.");
  }

  const firstRow = page.getByTestId("walk-in").filter({ hasText: first });
  const secondRow = page.getByTestId("walk-in").filter({ hasText: second });
  await expect(firstRow.getByTestId("wait")).toContainText(/Maintenant|≈ \d+ min/);
  await expect(secondRow.getByTestId("wait")).toContainText(/Maintenant|≈ \d+ min|Barbier indisponible/);

  await secondRow.getByRole("button", { name: "Parti" }).click();
  await expect(page.getByRole("status")).toHaveText("Client retiré de la file.");
  await expect(secondRow).toHaveCount(0);

  await firstRow.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByRole("status")).toHaveText("Visite commencée : elle est dans le planning.");
  await expect(firstRow).toHaveCount(0);
});

test("clients cannot open the walk-in queue", async ({ page }) => {
  await page.goto("/fr/login");
  await page.getByLabel("E-mail ou numéro de téléphone").fill("0550000004");
  await page.getByLabel("Mot de passe").fill("Password123!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByTestId("user-name")).toBeVisible();
  await page.goto("/fr/staff/queue");
  await expect(page).toHaveURL(/\/fr\/login/);
});
