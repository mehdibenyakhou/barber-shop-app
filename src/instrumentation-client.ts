import { initBotId } from "botid/client/core";
// Runs before the page is interactive, so the browser's install event is never missed.
import "@/features/install/prompt-store";

// Human check of the sign-up form, bookings without an account and SMS codes (see src/features/auth/human-check.ts). Its script is only
// downloaded when the form is sent. It exists only on Vercel.
if (process.env.NEXT_PUBLIC_HUMAN_CHECK) {
  initBotId({
    protect: ["/*/signup", "/*/book", "/*/my-bookings", "/*/loyalty"].map((path) => ({ path, method: "POST", advancedOptions: { checkLevel: "basic" } })),
  });
}
