import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "../Modal";

describe("Modal", () => {
  it("isOpen=false iken diyalogu DOM'a çizmez", () => {
    render(
      <Modal
        isOpen={false}
        onClose={vi.fn()}
        title="Bilet İade Onayı"
      >
        <p>İade işlemini onaylıyor musunuz?</p>
      </Modal>,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("isOpen=true iken erişilebilir diyalog render eder ve Escape tuşuyla kapanır", async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();

    render(
      <Modal
        isOpen
        onClose={handleClose}
        title="Bilet İade Onayı"
        description="Onayladığınızda iade süreci asenkron olarak başlatılır."
      >
        <p>KUZEY-101-A-14 koltuğu için iade talebi.</p>
      </Modal>,
    );

    const dialog = screen.getByRole("dialog", { name: "Bilet İade Onayı" });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(
      screen.getByText("KUZEY-101-A-14 koltuğu için iade talebi."),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("kapat butonuna tıklandığında onClose tetiklenir, içerik tıklamasında tetiklenmez", async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();

    render(
      <Modal isOpen onClose={handleClose} title="Koltuk Kilidi">
        <p>Koltuk 10 dakika boyunca sizin için ayrıldı.</p>
      </Modal>,
    );

    await user.click(
      screen.getByText("Koltuk 10 dakika boyunca sizin için ayrıldı."),
    );
    expect(handleClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Modalı kapat" }));
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});
