import { setupServer } from "msw/node";
import { handlers } from "./handlers";

/**
 * Node.js (Vitest) test ortamı için merkezi MSW sunucu örneği.
 *
 * Neden `msw/node` (`setupServer`)?
 * - Tarayıcıda Service Worker (`msw/browser`) kullanılırken, Vitest Node.js sürecinde çalıştığı
 *   için `@mswjs/interceptors` üzerinden doğrudan `fetch` çağrılarını ağ sınırında yakalar.
 * - Testler arası izolasyon `vitest.setup.ts` içindeki `server.resetHandlers()` ile sağlanır.
 */
export const server = setupServer(...handlers);
