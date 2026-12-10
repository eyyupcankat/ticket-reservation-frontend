import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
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

  it("USER rolü için Biletlerim ve kullanıcı menüsünden Profil & Güvenlik bağlantısını gösterir, yönetim panellerini gizler", async () => {
    const user = userEvent.setup();
    render(<Navbar user={{ name: "Ali Taraftar", role: "USER" }} />);

    expect(screen.getByRole("link", { name: "Biletlerim" })).toHaveAttribute(
      "href",
      "/tickets",
    );

    const userMenuTrigger = screen.getByRole("button", {
      name: "Ali Taraftar",
    });
    expect(userMenuTrigger).toHaveAttribute("aria-expanded", "false");

    await user.click(userMenuTrigger);
    expect(userMenuTrigger).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("menuitem", { name: "Profil & Güvenlik" }),
    ).toHaveAttribute("href", "/profile");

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

  it("kullanıcı menüsünde Çıkış Yap tıklandığında onLogout çağrılır ve menü kapanır", async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();

    render(
      <Navbar
        user={{ name: "Ali Taraftar", role: "USER" }}
        onLogout={onLogout}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Ali Taraftar" });
    await user.click(trigger);

    const logoutItem = screen.getByRole("menuitem", { name: "Çıkış Yap" });
    await user.click(logoutItem);

    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("açık kullanıcı menüsü Escape tuşu ile kapanır ve odağı tetikleyiciye döndürür", async () => {
    const user = userEvent.setup();

    render(
      <Navbar
        user={{ name: "Ali Taraftar", role: "USER" }}
        onLogout={vi.fn()}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Ali Taraftar" });
    await user.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("isLoggingOut=true iken Çıkış Yap düğmesi kilitlenir ve yüklenme metni gösterir", async () => {
    const user = userEvent.setup();

    render(
      <Navbar
        user={{ name: "Ali Taraftar", role: "USER" }}
        onLogout={vi.fn()}
        isLoggingOut
      />,
    );

    await user.click(screen.getByRole("button", { name: "Ali Taraftar" }));

    const logoutItem = screen.getByRole("menuitem", {
      name: "Çıkış yapılıyor...",
    });
    expect(logoutItem).toBeDisabled();
    expect(logoutItem).toHaveAttribute("aria-busy", "true");
  });

  it("mobil çekmecede onLogout verildiğinde Çıkış Yap butonunu gösterir ve tetikler", async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();

    render(
      <Navbar
        user={{ name: "Ali Taraftar", role: "USER" }}
        onLogout={onLogout}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Menüyü aç veya kapat" }),
    );

    const mobileLogoutBtn = screen.getByRole("button", { name: "Çıkış Yap" });
    await user.click(mobileLogoutBtn);

    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
