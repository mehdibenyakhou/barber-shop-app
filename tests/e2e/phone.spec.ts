import { expect, test } from "./fixtures";
import { newClient } from "./helpers";

test("a client confirms their number with an SMS code", async ({ page, request }) => {
  const phone = await newClient(page, "fr");
  await page.goto("/fr/my-bookings");
  const notice = page.getByTestId("phone-notice");
  await notice.getByRole("button", { name: "Recevoir un code par SMS" }).click();
  await expect(notice.getByRole("status")).toContainText("Un code a été envoyé par SMS");

  // The shop's phone is played by tests/fake-sms-gateway.mjs, which keeps the messages.
  const { text } = (await (await request.get(`http://127.0.0.1:9099/sent?phone=${encodeURIComponent(`+213${phone.slice(1)}`)}`)).json()) as { text: string };
  expect(text).toMatch(/^Mon Salon : votre code est \d{6}\. Valable 10 minutes\./);
  const code = /\d{6}/.exec(text)![0];

  await notice.getByLabel("Code à 6 chiffres").fill(code === "000000" ? "000001" : "000000");
  await notice.getByRole("button", { name: "Confirmer" }).click();
  await expect(notice.getByRole("alert")).toHaveText("Code incorrect.");
  await notice.getByRole("button", { name: "Renvoyer un code" }).click();
  await expect(notice.getByRole("alert")).toHaveText("Attendez une minute avant de demander un autre code.");

  await notice.getByLabel("Code à 6 chiffres").fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  await notice.getByRole("button", { name: "Confirmer" }).click();
  await expect(notice).toHaveCount(0);
  await page.goto("/fr/loyalty");
  await expect(page.getByTestId("stamp-count")).toHaveText("0/10");
});
