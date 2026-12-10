import { describe, expect, it } from "vitest";
import { createMemoryTokenStorage } from "@/shared/api";
import { createAuthStore } from "../store/authStore";

describe("authStore (Minimal İstemci Oturum Durumu)", () => {
  it("SSR hydration mismatch önlemek için başlangıçta isHydrated=false ve hasSessionToken=false olur", () => {
    const storage = createMemoryTokenStorage({
      accessToken: "existing-access",
      refreshToken: "existing-refresh",
    });
    const store = createAuthStore(storage);

    const state = store.getState();
    expect(state.isHydrated).toBe(false);
    expect(state.hasSessionToken).toBe(false);
    expect("user" in state).toBe(false);
  });

  it("hydrateFromStorage boş depoda isHydrated=true ve hasSessionToken=false ayarlar", () => {
    const storage = createMemoryTokenStorage();
    const store = createAuthStore(storage);

    store.getState().hydrateFromStorage();

    expect(store.getState().isHydrated).toBe(true);
    expect(store.getState().hasSessionToken).toBe(false);
  });

  it("hydrateFromStorage yalnızca refreshToken mevcutken bile hasSessionToken=true döner (single-flight refresh kurtarması)", () => {
    const storage = createMemoryTokenStorage({
      refreshToken: "only-refresh-token",
    });
    const store = createAuthStore(storage);

    store.getState().hydrateFromStorage();

    expect(store.getState().isHydrated).toBe(true);
    expect(store.getState().hasSessionToken).toBe(true);
  });

  it("markAuthenticated tokenları kaydeder ve clearSession fail-secure temizler", () => {
    const storage = createMemoryTokenStorage();
    const store = createAuthStore(storage);

    store.getState().markAuthenticated({
      accessToken: "access-123",
      refreshToken: "refresh-123",
    });

    expect(storage.getAccessToken()).toBe("access-123");
    expect(storage.getRefreshToken()).toBe("refresh-123");
    expect(store.getState().isHydrated).toBe(true);
    expect(store.getState().hasSessionToken).toBe(true);

    store.getState().clearSession();

    expect(storage.getAccessToken()).toBeNull();
    expect(storage.getRefreshToken()).toBeNull();
    expect(store.getState().isHydrated).toBe(true);
    expect(store.getState().hasSessionToken).toBe(false);
    expect(store.getState().suppressAuthRedirect).toBe(false);
  });

  it("clearSession({ suppressRedirect: true }) yönlendirme bastırma bayrağını açar ve reset/markAuthenticated sıfırlar", () => {
    const storage = createMemoryTokenStorage({
      accessToken: "access-123",
      refreshToken: "refresh-123",
    });
    const store = createAuthStore(storage);

    store.getState().clearSession({ suppressRedirect: true });
    expect(store.getState().hasSessionToken).toBe(false);
    expect(store.getState().suppressAuthRedirect).toBe(true);

    store.getState().resetAuthRedirectSuppression();
    expect(store.getState().suppressAuthRedirect).toBe(false);

    store.getState().clearSession({ suppressRedirect: true });
    store.getState().markAuthenticated({
      accessToken: "fresh-access",
      refreshToken: "fresh-refresh",
    });
    expect(store.getState().suppressAuthRedirect).toBe(false);
  });
});
