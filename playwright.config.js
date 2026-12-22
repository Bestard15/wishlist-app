import { defineConfig } from "@playwright/test";
// Antes: npm run emulators  y  npm run local
export default defineConfig({
  testDir: "e2e", workers: 3, fullyParallel: true, timeout: 45000, expect: { timeout: 7000 }, reporter: "line",
  use: { baseURL: "http://localhost:5180", viewport: { width: 390, height: 844 }, locale: "es-ES", actionTimeout: 7000 }
});
