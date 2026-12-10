import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/**
 * Vitest test koşucu yapılandırması (Java/Spring Boot'taki JUnit 5 + Surefire karşılığı).
 *
 * Neden bu ayarlar seçildi?
 * - `environment: "jsdom"`: Node.js içinde tarayıcı DOM API'lerini (`window`, `document`) simüle eder.
 * - `resolve.alias["@"]`: `tsconfig.json` içindeki `@/*` yol takma adını testlerde de birebir çözer
 *   (ESM uyumlu `fileURLToPath(new URL(...))` kullanarak `__dirname` bağımlılığından kaçınır).
 * - `setupFiles`: Her test dosyasından önce `@testing-library/jest-dom` matcher'larını ve
 *   MSW v3 (`onUnhandledFrame: "error"`) ağ yakalayıcısını otomatik başlatır.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/shared/mocks/vitest.setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["node_modules", ".next", "e2e"],
    clearMocks: true,
    restoreMocks: true,
  },
});
