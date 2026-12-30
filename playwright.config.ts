import { defineConfig, devices } from "@playwright/test";

const PORT = 3000;
const SMS_PORT = 9099;
const GOOGLE_PORT = 9098;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // CI runners are slower: sign-in and sign-up round trips plus the redirect can pass 5 s.
  expect: { timeout: process.env.CI ? 10_000 : 5_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "mobile",
      // PW_CHANNEL=chrome uses an installed Google Chrome instead of the Playwright download.
      use: { ...devices["Pixel 7"], channel: process.env.PW_CHANNEL || undefined },
      testIgnore: /settings\.spec\.ts/,
    },
    {
      // Shop-wide settings (currency, default language): only after every other spec.
      name: "settings",
      use: { ...devices["Pixel 7"], channel: process.env.PW_CHANNEL || undefined },
      testMatch: /settings\.spec\.ts/,
      dependencies: ["mobile"],
    },
  ],
  webServer: [
    {
      command: "node tests/fake-sms-gateway.mjs",
      port: SMS_PORT,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "node tests/fake-google.mjs",
      port: GOOGLE_PORT,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm run build && npm run start",
      port: PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      // Local stand-ins for Google and the shop's phone: no SMS is sent and nothing leaves this machine.
      env: {
        SMS_GATEWAY_USERNAME: "e2e",
        SMS_GATEWAY_PASSWORD: "e2e-fake-secret",
        SMS_GATEWAY_URL: `http://127.0.0.1:${SMS_PORT}`,
        GOOGLE_AUTH_CLIENT_ID: "e2e.apps.googleusercontent.com",
        GOOGLE_AUTH_CLIENT_SECRET: "e2e-fake-secret",
        GOOGLE_AUTH_EMULATOR_ORIGIN: `http://127.0.0.1:${GOOGLE_PORT}`,
      },
    },
  ],
});
