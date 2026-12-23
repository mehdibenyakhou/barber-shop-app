import { expect, test } from "./fixtures";
import { newClient } from "./helpers";

test("a client confirms their number with an SMS code", async ({ page }) => {
  // Google's robot check, always passed. The server talks to tests/fake-firebase.mjs.
  await page.route("https://www.google.com/recaptcha/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `let done; window.grecaptcha = {
        ready: (f) => f(),
        render: (_, options) => { done = options.callback; return 0; },
        execute: () => setTimeout(() => done("robot-check-passed"), 0),
      };`,
    }),
  );
  await newClient(page, "fr");
  await page.goto("/fr/my-bookings");
  const notice = page.getByTestId("phone-notice");
  await notice.getByRole("button", { name: "Recevoir un code par SMS" }).click();
  await expect(notice.getByRole("status")).toContainText("Un code a été envoyé par SMS");

  await notice.getByLabel("Code à 6 chiffres").fill("000000");
  await notice.getByRole("button", { name: "Confirmer" }).click();
  await expect(notice.getByRole("alert")).toHaveText("Code incorrect.");
  await notice.getByRole("button", { name: "Renvoyer un code" }).click();
  await expect(notice.getByRole("alert")).toHaveText("Attendez une minute avant de demander un autre code.");

  await notice.getByLabel("Code à 6 chiffres").fill("123 456");
  await notice.getByRole("button", { name: "Confirmer" }).click();
  await expect(notice).toHaveCount(0);
  await page.goto("/fr/loyalty");
  await expect(page.getByTestId("stamp-count")).toHaveText("0/10");
});
