import { expect, test } from "./fixtures";
import { chooseService, HAIRCUT, openDayWithSlots } from "./helpers";

const newPhone = () => `0557${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`;

test("a visitor books without an account, then cancels from the private link", async ({ page, browser }) => {
  await page.goto("/fr/book");
  await chooseService(page, HAIRCUT);
  await page.getByTestId("choose-barber").filter({ hasText: "Karim" }).click();
  const { slots } = await openDayWithSlots(page);
  const time = await slots.first().locator("span").first().innerText();
  await slots.first().click();
  await expect(page.getByTestId("confirm-booking")).toHaveText("Se connecter et confirmer");

  await page.getByText("Continuer sans compte").click();
  const guest = page.getByTestId("guest");
  await guest.getByLabel("Votre nom").fill("Visiteur Sans Compte");
  await guest.getByLabel(/Votre numéro de téléphone/).fill("12");
  await page.getByTestId("confirm-guest").click();
  await expect(guest.getByRole("alert")).toContainText("Vérifiez le numéro");
  await expect(guest.getByLabel("Votre nom")).toHaveValue("Visiteur Sans Compte");
  await guest.getByLabel(/Votre numéro de téléphone/).fill(newPhone());
  await page.getByTestId("confirm-guest").click();

  await expect(page).toHaveURL(/\/fr\/book\/guest\/[\w-]{43}$/);
  await expect(page.getByTestId("guest-appointment")).toContainText("Rendez-vous réservé");
  await expect(page.getByTestId("guest-appointment")).toContainText(time);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  // The link works on another device, without signing in.
  const other = await browser.newPage();
  await other.goto(page.url());
  await other.getByText("Annuler", { exact: true }).click();
  await other.getByRole("button", { name: "Confirmer l'annulation" }).click();
  await expect(other.getByRole("heading", { level: 1 })).toContainText("Annulé");
  await other.close();
});

test("a wrong private link shows nothing", async ({ page }) => {
  await page.goto(`/fr/book/guest/${"a".repeat(43)}`);
  await expect(page.getByRole("main")).toContainText("introuvable");
  await expect(page.getByTestId("guest-appointment")).toHaveCount(0);
});
