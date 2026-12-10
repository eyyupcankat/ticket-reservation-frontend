import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "../ToastProvider";

/**
 * `useToast` hook davranışını gerçek kullanıcı etkileşimleri üzerinden test eden yardımcı bileşen.
 */
function ToastHarness() {
  const { showToast, clearToasts } = useToast();

  return (
    <div>
      <button
        type="button"
        onClick={() =>
          showToast({
            variant: "success",
            title: "Koltuk Kilitlendi",
            message: "KUZEY-101-A-14 koltuğu 10 dakika boyunca ayrıldı.",
            durationMs: 0,
          })
        }
      >
        Başarı Göster
      </button>

      <button
        type="button"
        onClick={() =>
          showToast({
            variant: "error",
            title: "İşlem Başarısız",
            message: "409: Seçilen koltuk artık müsait değil.",
            durationMs: 0,
          })
        }
      >
        Hata Göster
      </button>

      <button
        type="button"
        onClick={() =>
          showToast({
            variant: "warning",
            message: "Kilit süreniz dolmak üzere.",
            durationMs: 3000,
          })
        }
      >
        Otomatik Kapanan Uyarı
      </button>

      <button type="button" onClick={clearToasts}>
        Tümünü Temizle
      </button>
    </div>
  );
}

function OutsideProviderConsumer() {
  useToast();
  return null;
}

describe("ToastProvider", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("useToast, ToastProvider dışında çağrıldığında erken hata (fail-fast) fırlatır", () => {
    // React'in yakalanmamış render hatası için konsola yazdığı beklenen gürültüyü sustur
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    expect(() => render(<OutsideProviderConsumer />)).toThrow(
      "useToast, ToastProvider içinde kullanılmalıdır.",
    );

    consoleErrorSpy.mockRestore();
  });

  it("showToast ile başarı (role='status') ve hata (role='alert') bildirimlerini render eder", async () => {
    const user = userEvent.setup();

    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Başarı Göster" }));
    const statusToast = screen.getByRole("status");
    expect(statusToast).toHaveTextContent("Koltuk Kilitlendi");
    expect(statusToast).toHaveTextContent(
      "KUZEY-101-A-14 koltuğu 10 dakika boyunca ayrıldı.",
    );

    await user.click(screen.getByRole("button", { name: "Hata Göster" }));
    const alertToast = screen.getByRole("alert");
    expect(alertToast).toHaveTextContent("İşlem Başarısız");
    expect(alertToast).toHaveTextContent(
      "409: Seçilen koltuk artık müsait değil.",
    );
  });

  it("kapat butonuna tıklandığında ilgili bildirimi manuel olarak kaldırır", async () => {
    const user = userEvent.setup();

    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Başarı Göster" }));
    expect(screen.getByRole("status")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Bildirimi kapat" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("durationMs süresi dolduğunda bildirimi otomatik olarak kaldırır", () => {
    vi.useFakeTimers();

    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    // Fake timer aktifken userEvent'in iç zamanlayıcılarıyla kilitlenmemek için senkron fireEvent kullanılır
    fireEvent.click(
      screen.getByRole("button", { name: "Otomatik Kapanan Uyarı" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Kilit süreniz dolmak üzere.",
    );

    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(screen.getByRole("alert")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clearToasts tüm aktif bildirimleri tek seferde temizler", async () => {
    const user = userEvent.setup();

    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Başarı Göster" }));
    await user.click(screen.getByRole("button", { name: "Hata Göster" }));

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Tümünü Temizle" }));

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
