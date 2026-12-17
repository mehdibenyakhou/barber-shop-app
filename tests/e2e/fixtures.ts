import { test as base } from "@playwright/test";

export { expect, type Page } from "@playwright/test";

/**
 * page.goto() also waits for the network to go quiet, so the page is hydrated
 * before a test clicks or picks an option. On a slow CI runner an early
 * interaction can otherwise hit the server-rendered HTML before React handles it.
 */
export const test = base.extend({
  page: async ({ page }, provide) => {
    const goto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const response = await goto(url, options);
      // Best effort: a page that keeps fetching (live data) must not stall the test.
      await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
      return response;
    };
    await provide(page);
  },
});
