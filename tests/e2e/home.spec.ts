import { expect, test } from "@playwright/test";

test("root redirects to the French home page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bienvenue au salon");
});

test("Arabic page is right-to-left", async ({ page }) => {
  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("مرحبًا بكم في الصالون");
});

test("language switcher changes every string", async ({ page }) => {
  await page.goto("/fr");
  await page.getByRole("combobox").selectOption("en");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to the shop");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});
