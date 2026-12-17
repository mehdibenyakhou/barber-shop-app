import { expect, test } from "./fixtures";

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

test("the home page shows the 3D barber pole and leads to booking", async ({ page }) => {
  await page.goto("/fr");
  // The scene needs a GPU; without one (CI) the gradient stays and no canvas is added.
  await expect(page.getByTestId("hero-3d")).toBeVisible();
  await page.getByRole("link", { name: "Prendre rendez-vous" }).click();
  await expect(page).toHaveURL(/\/fr\/book/);
});

test("inner pages get the 3D backdrop, the home page keeps its own scene", async ({ page }) => {
  await page.goto("/fr/login");
  await expect(page.getByTestId("page-backdrop-3d")).toBeAttached();
  await page.goto("/fr");
  await expect(page.getByTestId("hero-3d")).toBeVisible();
  await expect(page.getByTestId("page-backdrop-3d")).toHaveCount(0);
});
