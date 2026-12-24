import { expect, test } from "./fixtures";
import { openHeaderMenu } from "./helpers";

test("root redirects to the French home page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/ALLURE NETTE/);
});

test("Arabic page is right-to-left", async ({ page }) => {
  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/مظهر أنيق/);
});

test("language switcher changes every string", async ({ page }) => {
  await page.goto("/fr");
  await openHeaderMenu(page);
  await page.getByRole("combobox").selectOption("en");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/LOOK SHARP/);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("the home page leads to booking", async ({ page }) => {
  await page.goto("/fr");
  await expect(page.getByTestId("hero").locator("img")).toHaveJSProperty("complete", true);
  await page.getByTestId("hero").getByRole("link", { name: "Réserver" }).click();
  await expect(page).toHaveURL(/\/fr\/book/);
});

test("the menu goes to a section of the home page, from any page", async ({ page }) => {
  await page.goto("/fr/login");
  await openHeaderMenu(page);
  await page.locator("#header-menu").getByRole("link", { name: "Galerie" }).click();
  await expect(page).toHaveURL(/\/fr#gallery$/);
  await expect(page.getByRole("heading", { name: "L'atmosphère" })).toBeInViewport();
  await expect(page.getByTestId("header-menu-button")).toHaveAttribute("aria-expanded", "false");
});

test("no page scrolls sideways on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/fr", "/ar", "/fr/book", "/ar/book", "/fr/login", "/fr/signup", "/fr/privacy"]) {
    await page.goto(path);
    // The lists are streamed in: measure the finished page.
    await page.waitForLoadState("networkidle");
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, path).toBe(0);
  }
});

test("an unknown address shows the translated not-found page", async ({ page }) => {
  for (const [locale, title, back] of [
    ["fr", "Page introuvable", "Retour à l'accueil"],
    ["ar", "الصفحة غير موجودة", "العودة"],
  ] as const) {
    await page.goto(`/${locale}/nope/nope`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("link", { name: back })).toBeVisible();
  }
});
