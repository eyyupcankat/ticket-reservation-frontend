import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Alert } from "../Alert";

describe("Alert", () => {
  it("info (varsayılan) ve success varyantları için role='status' ile render edilir", () => {
    const { rerender, container } = render(
      <Alert>Stadyum kapıları maçtan 2 saat önce açılır.</Alert>,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Stadyum kapıları maçtan 2 saat önce açılır.",
    );
    expect(container.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );

    rerender(
      <Alert variant="success" title="Ödeme Onaylandı">
        Dijital biletiniz hesabınıza tanımlandı.
      </Alert>,
    );

    const statusRegion = screen.getByRole("status");
    expect(statusRegion).toHaveTextContent("Ödeme Onaylandı");
    expect(statusRegion).toHaveTextContent(
      "Dijital biletiniz hesabınıza tanımlandı.",
    );
  });

  it("warning ve error varyantları için role='alert' ile render edilir", () => {
    const { rerender } = render(
      <Alert variant="warning" title="Koltuk Kilidi Bitmek Üzere">
        İşlemi tamamlamak için son 2 dakikanız kaldı.
      </Alert>,
    );

    const warningAlert = screen.getByRole("alert");
    expect(warningAlert).toHaveTextContent("Koltuk Kilidi Bitmek Üzere");
    expect(warningAlert).toHaveTextContent(
      "İşlemi tamamlamak için son 2 dakikanız kaldı.",
    );

    rerender(
      <Alert variant="error" title="Koltuk Çakışması">
        Seçtiğiniz koltuk başka bir taraftar tarafından kilitlendi.
      </Alert>,
    );

    const errorAlert = screen.getByRole("alert");
    expect(errorAlert).toHaveTextContent("Koltuk Çakışması");
    expect(errorAlert).toHaveTextContent(
      "Seçtiğiniz koltuk başka bir taraftar tarafından kilitlendi.",
    );
  });

  it("onDismiss verilmediğinde kapatma butonu göstermez, verildiğinde tıklama ile onDismiss çağırır", async () => {
    const user = userEvent.setup();
    const handleDismiss = vi.fn();

    const { rerender } = render(<Alert variant="info">Bakım duyurusu.</Alert>);

    expect(
      screen.queryByRole("button", { name: "Bildirimi kapat" }),
    ).not.toBeInTheDocument();

    rerender(
      <Alert variant="error" onDismiss={handleDismiss}>
        Ödeme servisine geçici olarak ulaşılamıyor.
      </Alert>,
    );

    const dismissButton = screen.getByRole("button", {
      name: "Bildirimi kapat",
    });
    expect(dismissButton).toBeInTheDocument();

    await user.click(dismissButton);
    expect(handleDismiss).toHaveBeenCalledTimes(1);
  });
});
