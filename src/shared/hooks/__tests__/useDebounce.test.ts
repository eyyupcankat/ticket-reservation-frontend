import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDebounce } from "../useDebounce";

describe("useDebounce", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ilk render anında başlangıç değerini gecikmesiz olarak döndürür", () => {
    vi.useFakeTimers();

    const { result } = renderHook(({ value }) => useDebounce(value, 300), {
      initialProps: { value: "Galatasaray" },
    });

    expect(result.current).toBe("Galatasaray");
  });

  it("gecikme süresi dolmadan ara değerleri yayınlamaz; süre dolunca son değeri döndürür", () => {
    vi.useFakeTimers();

    const { result, rerender } = renderHook(
      ({ value }) => useDebounce(value, 300),
      {
        initialProps: { value: "" },
      },
    );

    rerender({ value: "G" });
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(result.current).toBe("");

    // Yeni girdi önceki zamanlayıcıyı sıfırlamalıdır
    rerender({ value: "Ga" });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current).toBe("");

    rerender({ value: "Galatasaray" });
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current).toBe("");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe("Galatasaray");
  });

  it("unmount edildiğinde aktif zamanlayıcıyı temizler ve sızıntı bırakmaz", () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    const { rerender, unmount } = renderHook(
      ({ value }) => useDebounce(value, 300),
      {
        initialProps: { value: "FB" },
      },
    );

    rerender({ value: "Fenerbahçe" });
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });

  it("delayMs <= 0 verildiğinde gecikme olmadan anlık değeri döndürür", () => {
    vi.useFakeTimers();

    const { result, rerender } = renderHook(
      ({ value, delay }) => useDebounce(value, delay),
      {
        initialProps: { value: "BJK", delay: 0 },
      },
    );

    rerender({ value: "Beşiktaş", delay: 0 });
    expect(result.current).toBe("Beşiktaş");

    rerender({ value: "Trabzonspor", delay: -100 });
    expect(result.current).toBe("Trabzonspor");
  });
});
