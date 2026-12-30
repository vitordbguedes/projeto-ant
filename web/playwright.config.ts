import { defineConfig, devices } from "@playwright/test";

const executablePath = process.env["CHROMIUM"];
const chromium = { launchOptions: executablePath ? { executablePath } : {} };

/** O caminho inteiro e os testes de tela pequena. As línguas e larguras já rodam uma vez, no computador. */
const phone = /(celular|fluxo|minha)\.spec\.ts/;

/**
 * Roda contra o build, e não contra o servidor de desenvolvimento: é o build que vai para o ar.
 * Todo navegador do iPhone usa o motor do Safari (WebKit). No Android, Chrome, Brave e o app do Google usam o do
 * Chrome (Chromium), e o Firefox usa o dele. Os três motores cobrem todos.
 */
export default defineConfig({
  testDir: "tests/navegador",
  fullyParallel: true,
  retries: process.env["CI"] ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:4173/",
    reducedMotion: "reduce",
  },
  projects: [
    { name: "computador", testIgnore: /celular/, use: chromium },
    { name: "android", testMatch: phone, use: { ...devices["Pixel 7"], ...chromium } },
    { name: "android-deitado", testMatch: phone, use: { ...devices["Pixel 7 landscape"], ...chromium } },
    { name: "iphone", testMatch: phone, use: devices["iPhone 15"] },
    { name: "iphone-deitado", testMatch: phone, use: devices["iPhone 15 landscape"] },
    { name: "iphone-pequeno", testMatch: phone, use: devices["iPhone SE"] },
    { name: "safari", testMatch: phone, use: devices["Desktop Safari"] },
    {
      name: "firefox",
      testMatch: phone,
      use: {
        browserName: "firefox",
        viewport: { width: 412, height: 780 },
        hasTouch: true,
        launchOptions: { firefoxUserPrefs: { "webgl.force-enabled": true } },
      },
    },
  ],
  webServer: {
    command: "npm run preview -- --strictPort",
    url: "http://localhost:4173/",
    reuseExistingServer: !process.env["CI"],
  },
});
