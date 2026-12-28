import { defineConfig } from "@playwright/test";

const executablePath = process.env["CHROMIUM"];

/** Roda contra o build, e não contra o servidor de desenvolvimento: é o build que vai para o ar. */
export default defineConfig({
  testDir: "tests/navegador",
  fullyParallel: true,
  retries: process.env["CI"] ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:4173/",
    reducedMotion: "reduce",
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: {
    command: "npm run preview -- --strictPort",
    url: "http://localhost:4173/",
    reuseExistingServer: !process.env["CI"],
  },
});
