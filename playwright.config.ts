import { defineConfig, devices } from "@playwright/test";

// End-to-end tests: the built page in a real Chromium, driven by real pointer
// and key events, for what jsdom cannot show — which element a touch lands on,
// the order a press moves the focus in, and when the browser runs the work a
// handler queues. `pnpm test` stays the gate for everything else.

/** A Chromium already on the machine, used in place of the one Playwright downloads. */
const executablePath = process.env["PLAYWRIGHT_CHROMIUM_EXECUTABLE"];
const PORT = 5189;
/** The dev server the embedding spec mounts the glass from, as another page imports it. */
const EMBED_PORT = 5190;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: 0,
  reporter: process.env["CI"] ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: "embed.spec.ts",
      use: { ...devices["Desktop Chrome"], ...(executablePath ? { launchOptions: { executablePath } } : {}) },
    },
    // WebKit paints differently from Chromium where the CSS it supports differs, and
    // sends a click elsewhere where a control takes the pointer, and hands a screen
    // reader the outline of a rounded control; it runs only the tests about those (`pnpm exec playwright install webkit` once first).
    {
      name: "webkit",
      testMatch: /(clip|press-reach|card-list|chip-name|policy|square-controls)\.spec\.ts/,
      use: { ...devices["Desktop Safari"] },
    },
    {
      name: "embed",
      testMatch: "embed.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${EMBED_PORT}/`, ...(executablePath ? { launchOptions: { executablePath } } : {}) },
    },
  ],
  webServer: [
    {
      command: `pnpm exec vite build --logLevel warn && pnpm exec vite preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      // `--bypass-lock` lets it start beside a dev server already running on this checkout.
      command: `pnpm exec vite --port ${EMBED_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${EMBED_PORT}/`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
