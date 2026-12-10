import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  FixtureRowList,
  MatchdayHero,
  type ShowcaseMatchItem,
} from "../index";

const DERBY_MATCH: ShowcaseMatchItem = {
  id: "11111111-1111-4111-8111-111111111111",
  league: "Trendyol Süper Lig",
  matchWeek: 24,
  season: "2026–2027",
  homeTeam: "Galatasaray",
  awayTeam: "Fenerbahçe",
  homeTeamCode: "GS",
  awayTeamCode: "FB",
  venueName: "RAMS Park",
  city: "İstanbul",
  dateLabel: "14 Mar Cmt",
  kickoffTime: "19:00",
  doorsOpenTime: "17:00",
  minPriceTry: 1450,
  availableSeats: 1840,
  totalCapacity: 52600,
  demandLevel: "high-demand",
  isDerby: true,
  isVerified: true,
  status: "PUBLISHED",
};

const REGULAR_MATCH: ShowcaseMatchItem = {
  id: "44444444-4444-4444-8444-444444444444",
  league: "Trendyol Süper Lig",
  matchWeek: 24,
  season: "2026–2027",
  homeTeam: "Trabzonspor",
  awayTeam: "Samsunspor",
  homeTeamCode: "TS",
  awayTeamCode: "SAM",
  venueName: "Papara Park",
  city: "Trabzon",
  dateLabel: "22 Mar Paz",
  kickoffTime: "16:00",
  doorsOpenTime: "14:00",
  minPriceTry: 650,
  availableSeats: 14800,
  totalCapacity: 40782,
  demandLevel: "available",
  isDerby: false,
  isVerified: true,
  status: "PUBLISHED",
};

describe("MatchdayHero", () => {
  it("öne çıkan derbi başlığını, gerçek stadyum görselini, fiyat/koltuk özetini ve erişilebilir CTA linklerini render eder", () => {
    render(<MatchdayHero match={DERBY_MATCH} />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /Galatasaray.*Fenerbahçe/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Haftanın Derbisi")).toBeInTheDocument();
    expect(screen.getByText("RAMS Park, İstanbul")).toBeInTheDocument();
    expect(screen.getByText("₺1.450")).toBeInTheDocument();
    expect(screen.getByText(/1\.840 \/ 52\.600/)).toBeInTheDocument();

    expect(
      screen.getByRole("img", { name: /RAMS Park/i }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Tribünden Koltuk Seç" }),
    ).toHaveAttribute("href", `/matches/${DERBY_MATCH.id}`);
    expect(
      screen.getByRole("link", { name: "Tüm Fikstürü Gör" }),
    ).toHaveAttribute("href", "/matches");

    expect(
      screen.getByRole("link", { name: /Thorn Lightning.*CC BY 2\.0 AT/ }),
    ).toHaveAttribute(
      "href",
      expect.stringContaining("commons.wikimedia.org"),
    );
  });
});

describe("FixtureRowList", () => {
  it("haftanın fikstür satırlarını başlama saati, kalan koltuk, başlangıç fiyatı ve bilet linkleriyle render eder", () => {
    render(
      <FixtureRowList
        matches={[DERBY_MATCH, REGULAR_MATCH]}
        subtitle="24. Hafta karşılaşmaları"
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Haftanın Fikstürü" }),
    ).toBeInTheDocument();
    expect(screen.getByText("24. Hafta karşılaşmaları")).toBeInTheDocument();

    expect(screen.getByText("19:00")).toBeInTheDocument();
    expect(screen.getByText("₺1.450")).toBeInTheDocument();
    expect(screen.getByText("Yoğun Talep")).toBeInTheDocument();
    expect(screen.getByText("1.840 koltuk müsait")).toBeInTheDocument();

    expect(screen.getByText("16:00")).toBeInTheDocument();
    expect(screen.getByText("₺650")).toBeInTheDocument();
    expect(screen.getByText("Müsait")).toBeInTheDocument();
    expect(screen.getByText("14.800 koltuk müsait")).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: "Galatasaray - Fenerbahçe için bilet seç",
      }),
    ).toHaveAttribute("href", `/matches/${DERBY_MATCH.id}`);
    expect(
      screen.getByRole("link", {
        name: "Trabzonspor - Samsunspor için bilet seç",
      }),
    ).toHaveAttribute("href", `/matches/${REGULAR_MATCH.id}`);
  });
});
