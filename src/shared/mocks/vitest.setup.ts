import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./server";

/**
 * Global Vitest test yaşam döngüsü kurulumu.
 *
 * Güvenlik ve İzolasyon Stratejisi:
 * 1. `onUnhandledFrame: "error"` (MSW v3 — eski `onUnhandledRequest` karşılığı, Fail-Secure):
 *    Test sırasında mock handler'ı tanımlanmamış herhangi bir HTTP/WS/SSE ağ çağrısı yapılırsa
 *    isteği sessizce gerçek ağa göndermek yerine testi anında kırar.
 * 2. `afterEach`: React Testing Library DOM ağacını (`cleanup()`) ve test içi geçici
 *    `server.use(...)` override'larını (`server.resetHandlers()`) sıfırlar.
 * 3. `afterAll`: Tüm testler bittiğinde ağ yakalayıcısını temizce kapatır.
 */
beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
