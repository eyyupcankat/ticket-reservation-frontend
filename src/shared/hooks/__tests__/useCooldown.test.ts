import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCooldownStorage, useCooldown } from "../useCooldown";

describe("useCooldown (2FA OTP Geri Sayım Hook'u)", () => {
  const TEST_STORAGE_KEY = "test_otp_cooldown_key";

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T20:00:00.000Z"));
    window.sessionStorage.clear();
  });

  afterEach(() => {
    clearCooldownStorage(TEST_STORAGE_KEY);
    window.sessionStorage.clear();
    vi.useRealTimers();
  });

  it("başlangıçta pasif (remainingSeconds: 0, isActive: false) durumdadır", () => {
    const { result } = renderHook(() => useCooldown());

    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.isActive).toBe(false);
  });

  it("start() çağrıldığında 60 saniyeden başlayıp saniye saniye 0'a iner ve durur", () => {
    const { result } = renderHook(() => useCooldown(60));

    act(() => {
      result.current.start();
    });

    expect(result.current.remainingSeconds).toBe(60);
    expect(result.current.isActive).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.remainingSeconds).toBe(59);

    act(() => {
      vi.advanceTimersByTime(59_000);
    });
    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.isActive).toBe(false);

    // 0'a ulaştıktan sonra negatif değere düşmez
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.isActive).toBe(false);
  });

  it("start(customSeconds) ile özel geri sayım süresi başlatabilir ve reset() ile sıfırlar", () => {
    const { result } = renderHook(() =>
      useCooldown(60, { storageKey: TEST_STORAGE_KEY }),
    );

    act(() => {
      result.current.start(30);
    });

    expect(result.current.remainingSeconds).toBe(30);
    expect(window.sessionStorage.getItem(TEST_STORAGE_KEY)).not.toBeNull();

    act(() => {
      result.current.reset();
    });

    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.isActive).toBe(false);
    expect(window.sessionStorage.getItem(TEST_STORAGE_KEY)).toBeNull();
  });

  it("storageKey verildiğinde F5 (unmount + remount) sonrası kalan saniyeyi korur", () => {
    const firstMount = renderHook(() =>
      useCooldown(60, { storageKey: TEST_STORAGE_KEY }),
    );

    act(() => {
      firstMount.result.current.start(60);
    });

    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(firstMount.result.current.remainingSeconds).toBe(45);

    // Sayfa yenilenmesi simülasyonu
    firstMount.unmount();

    act(() => {
      vi.advanceTimersByTime(5_000);
    });

    const secondMount = renderHook(() =>
      useCooldown(60, { storageKey: TEST_STORAGE_KEY }),
    );
    expect(secondMount.result.current.remainingSeconds).toBe(40);
    expect(secondMount.result.current.isActive).toBe(true);

    act(() => {
      vi.advanceTimersByTime(40_000);
    });
    expect(secondMount.result.current.remainingSeconds).toBe(0);
    expect(secondMount.result.current.isActive).toBe(false);
    expect(window.sessionStorage.getItem(TEST_STORAGE_KEY)).toBeNull();
  });

  it("süresi dolmuş veya bozuk sessionStorage verisini güvenle temizleyip 0 döner", () => {
    window.sessionStorage.setItem(
      TEST_STORAGE_KEY,
      String(Date.now() - 10_000),
    );

    const expiredHook = renderHook(() =>
      useCooldown(60, { storageKey: TEST_STORAGE_KEY }),
    );
    expect(expiredHook.result.current.remainingSeconds).toBe(0);
    expect(window.sessionStorage.getItem(TEST_STORAGE_KEY)).toBeNull();
    expiredHook.unmount();

    window.sessionStorage.setItem(TEST_STORAGE_KEY, "not-a-number");
    const malformedHook = renderHook(() =>
      useCooldown(60, { storageKey: TEST_STORAGE_KEY }),
    );
    expect(malformedHook.result.current.remainingSeconds).toBe(0);
    expect(window.sessionStorage.getItem(TEST_STORAGE_KEY)).toBeNull();
  });

  it("unmount sonrası aktif zamanlayıcıları sızıntı bırakmadan temizler", () => {
    const clearIntervalSpy = vi.spyOn(globalThis, "clearInterval");
    const { result, unmount } = renderHook(() => useCooldown(60));

    act(() => {
      result.current.start();
    });
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();

    expect(clearIntervalSpy).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    clearIntervalSpy.mockRestore();
  });
});
