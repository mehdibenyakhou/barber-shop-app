import fr from "../../src/i18n/messages/fr.json";
import ar from "../../src/i18n/messages/ar.json";
import { expect, test } from "./fixtures";
import { bookAFreeSlot, chooseService, HAIRCUT, openDayWithSlots } from "./helpers";

const messages = { fr, ar } as const;

// The whole v1 loop, in French and in Arabic: a client books online, the barber sees the
// visit in their schedule, takes the payment, and the visit ends up done and paid.
for (const locale of ["fr", "ar"] as const) {
  test(`full journey: booking → schedule → payment (${locale})`, async ({ browser }) => {
    test.slow();
    const m = messages[locale];
    const clientName = `Parcours ${locale} ${Date.now().toString(36)}`;

    // 1. The client signs up and books a haircut with Karim.
    const client = await browser.newPage();
    await client.goto(`/${locale}/signup`);
    await client.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    await client.locator('input[name="fullName"]').fill(clientName);
    await client.locator('input[name="identifier"]').fill(`07${Math.floor(Math.random() * 1e8).toString().padStart(8, "0")}`);
    await client.locator('input[name="password"]').fill("Password123!");
    await client.locator('button[type="submit"]').click();
    await expect(client.getByTestId("user-name")).toHaveText(clientName, { timeout: 15_000 });
    await client.goto(`/${locale}/book`);
    await expect(client.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    await chooseService(client, HAIRCUT);
    await client.getByTestId("choose-barber").filter({ hasText: "Karim" }).click();
    await openDayWithSlots(client);
    const day = await bookAFreeSlot(client);
    await expect(client.getByTestId("confirmation")).toContainText(m.Booking.confirmed);
    await client.close();

    // 2. Karim signs in and finds the visit in his schedule for that day.
    const barber = await browser.newPage();
    await barber.goto(`/${locale}/login`);
    await barber.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    await barber.locator('input[name="identifier"]').fill("karim@salon.test");
    await barber.locator('input[name="password"]').fill("Password123!");
    await barber.locator('button[type="submit"]').click();
    await expect(barber.getByTestId("user-name")).toBeVisible({ timeout: 15_000 });
    await barber.goto(`/${locale}/staff?day=${day}`);
    await barber.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    const visit = barber.getByTestId("appointment").filter({ hasText: clientName });
    await expect(visit.getByTestId("appointment-status")).toHaveText(m.Staff.status.booked);

    // 3. He takes the payment (cash, the default method).
    await visit.getByRole("link", { name: m.Staff.checkout }).click();
    await expect(barber.getByRole("heading", { name: m.Checkout.title })).toBeVisible();
    await barber.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    await barber.getByRole("button", { name: m.Checkout.submit }).click();

    // 4. Back on the schedule: done and paid.
    await expect(barber.getByRole("status")).toHaveText(m.Staff.paidDone);
    const paid = barber.getByTestId("appointment").filter({ hasText: clientName });
    await expect(paid.getByTestId("appointment-status")).toHaveText(m.Staff.status.done);
    await expect(paid.getByTestId("paid")).toBeVisible();
    await barber.close();
  });
}
