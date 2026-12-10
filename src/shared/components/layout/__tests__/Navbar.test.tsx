import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Navbar } from "../Navbar";

describe("Navbar", () => {
  it("anonim kullanıcı için yalnızca herkese açık ve giriş/kayıt bağlantılarını gösterir", () => {
    render(<Navbar user={null} />);

    expect(screen.getByRole("link", { name: "Maçlar" })).toHaveAttribute(
      "href",
      "/matches",
    );
    expect(screen.getByRole("link", { name: "Stadyumlar" })).toHaveAttribute(
      "href",
      "/venues",
    );
    expect(screen.getByRole("link", { name: "Giriş Yap" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.getByRole("link", { name: "Kayıt Ol" })).toHaveAttribute(
      "href",
      "/register",
    );

    expect(
      screen.queryByRole("link", { name: "Biletlerim" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Organizatör Paneli" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Admin Paneli" }),
    ).not.toBeInTheDocument();
  });

  it("USER rolü için Biletlerim ve profil bağlantısını gösterir, yönetim panellerini gizler", () => {
    render(<Navbar user={{ name: "Ali Taraftar", role: "USER" }} />);

    expect(screen.getByRole("link", { name: "Biletlerim" })).toHaveAttribute(
      "href",
      "/tickets",
    );
    expect(screen.getByRole("link", { name: "Ali Taraftar" })).toHaveAttribute(
      "href",
      "/profile",
    );
    expect(
      screen.queryByRole("link", { name: "Giriş Yap" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Organizatör Paneli" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Admin Paneli" }),
    ).not.toBeInTheDocument();
  });

  it("ORGANIZER rolü için Organizatör Panelini gösterir, Admin Panelini gizler", () => {
    render(<Navbar user={{ name: "Kulüp Yetkilisi", role: "ORGANIZER" }} />);

    expect(
      screen.getByRole("link", { name: "Organizatör Paneli" }),
    ).toHaveAttribute("href", "/organizer");
    expect(screen.getByRole("link", { name: "Biletlerim" })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Admin Paneli" }),
    ).not.toBeInTheDocument();
  });

  it("ADMIN rolü için hem Organizatör hem Admin Paneli bağlantılarını gösterir", () => {
    render(<Navbar user={{ name: "Sistem Admin", role: "ADMIN" }} />);

    expect(screen.getByRole("link", { name: "Admin Paneli" })).toHaveAttribute(
      "href",
      "/admin",
    );
    expect(
      screen.getByRole("link", { name: "Organizatör Paneli" }),
    ).toHaveAttribute("href", "/organizer");
    expect(screen.getByRole("link", { name: "Biletlerim" })).toBeInTheDocument();
  });

  it("isAuthLoading=true iken Giriş Yap / Kayıt Ol butonları yerine yükleme göstergesi sunar", () => {
    render(<Navbar user={null} isAuthLoading />);

    expect(
      screen.getByRole("status", { name: "Oturum bilgisi yükleniyor" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Giriş Yap" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Kayıt Ol" }),
    ).not.toBeInTheDocument();
  });

  it("mobil menü düğmesi aria-expanded durumunu açıp kapatır", async () => {
    const user = userEvent.setup();
    render(<Navbar user={null} />);

    const toggleButton = screen.getByRole("button", {
      name: "Menüyü aç veya kapat",
    });
    expect(toggleButton).toHaveAttribute("aria-expanded", "false");

    await user.click(toggleButton);
    expect(toggleButton).toHaveAttribute("aria-expanded", "true");

    await user.click(toggleButton);
    expect(toggleButton).toHaveAttribute("aria-expanded", "false");
  });
});
