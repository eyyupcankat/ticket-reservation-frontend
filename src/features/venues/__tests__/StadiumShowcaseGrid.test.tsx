import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { STADIUM_CATALOG } from "@/shared/lib/stadiumCatalog";
import {
  mapCatalogToShowcaseStadium,
  mapVenueToShowcaseStadium,
  StadiumShowcaseGrid,
} from "../index";

describe("StadiumShowcaseGrid", () => {
  it("4 gerçek Süper Lig stadyumunu fotoğraf alt metni, kapasite ve Wikimedia Commons atfıyla render eder", () => {
    render(
      <StadiumShowcaseGrid
        stadiums={STADIUM_CATALOG.map(mapCatalogToShowcaseStadium)}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Süper Lig Stadyumları" }),
    ).toBeInTheDocument();

    expect(screen.getAllByRole("article")).toHaveLength(4);
    expect(
      screen.getByRole("heading", { level: 3, name: "RAMS Park" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Ülker Stadyumu" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Tüpraş Stadyumu" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Papara Park" }),
    ).toBeInTheDocument();

    expect(screen.getByText("52.600")).toBeInTheDocument();
    expect(screen.getByText("47.834")).toBeInTheDocument();
    expect(screen.getByText("42.590")).toBeInTheDocument();
    expect(screen.getByText("40.782")).toBeInTheDocument();

    expect(
      screen.getByRole("img", { name: /RAMS Park/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Ülker Stadyumu/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Tüpraş Stadyumu/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Papara Park/i }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Tüm Stadyumlar" }),
    ).toHaveAttribute("href", "/venues");
    expect(
      screen.getByRole("link", { name: /Matt Growcoot · CC BY-SA 4\.0/ }),
    ).toHaveAttribute(
      "href",
      "https://commons.wikimedia.org/wiki/File:Vodafone_Park.jpg",
    );
  });

  it("katalogda eşleşmeyen özel stadyumu sahte fotoğraf koymadan tipografik editorial kart ve /matches?venueName bağlantısıyla render eder", () => {
    const customStadium = mapVenueToShowcaseStadium({
      id: "99999999-9999-4999-8999-999999999999",
      name: "Anadolu Şehir Stadyumu",
      city: "Eskişehir",
      address: "Sazova Spor Kompleksi, Eskişehir",
      capacity: null,
      createdAt: "2026-12-01T10:00:00",
      updatedAt: "2026-12-01T10:00:00",
    });

    render(<StadiumShowcaseGrid stadiums={[customStadium]} />);

    expect(
      screen.getByRole("heading", { level: 3, name: "Anadolu Şehir Stadyumu" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("Kapasite belirtilmedi")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Maçları Gör" }),
    ).toHaveAttribute(
      "href",
      `/matches?venueName=${encodeURIComponent("Anadolu Şehir Stadyumu")}`,
    );
  });
});
