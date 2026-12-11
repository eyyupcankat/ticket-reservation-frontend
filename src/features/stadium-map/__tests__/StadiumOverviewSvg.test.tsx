import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  StadiumOverviewSvg,
  type BlockAvailabilitySummary,
} from "../components/StadiumOverviewSvg";
import type { StadiumLayoutV1 } from "../schemas/stadiumLayoutSchemas";

const TEST_LAYOUT: StadiumLayoutV1 = {
  version: 1,
  venueName: "RAMS Park",
  viewBox: { width: 1000, height: 700 },
  pitch: { x: 260, y: 220, width: 480, height: 260 },
  stands: [
    { id: "KUZEY", label: "Kuzey Tribünü", shortLabel: "Kuzey" },
    { id: "VIP", label: "VIP Tribün", shortLabel: "VIP" },
    { id: "GUNEY", label: "Güney Tribünü", shortLabel: "Güney" },
  ],
  blocks: [
    {
      stand: "KUZEY",
      sectionCode: "KUZEY-101",
      displayName: "Kuzey Alt 101",
      polygon: [
        [220, 80],
        [420, 80],
        [420, 160],
        [220, 160],
      ],
      defaultPrice: 950,
      isGeneralAdmission: false,
      rows: [
        { rowLabel: "A", seatCount: 25 },
        { rowLabel: "B", seatCount: 25 },
      ],
    },
    {
      stand: "VIP",
      sectionCode: "VIP-101",
      displayName: "VIP Loca 101",
      polygon: [
        [180, 220],
        [240, 220],
        [240, 360],
        [180, 360],
      ],
      defaultPrice: 3200,
      isGeneralAdmission: false,
      rows: [
        { rowLabel: "A", seatCount: 10, priceOverride: 4500 },
        { rowLabel: "B", seatCount: 10 },
      ],
    },
    {
      stand: "GUNEY",
      sectionCode: "GUNEY-GA",
      displayName: "Güney Kale Arkası",
      polygon: [
        [220, 540],
        [420, 540],
        [420, 620],
        [220, 620],
      ],
      defaultPrice: 650,
      isGeneralAdmission: true,
      generalAdmissionCapacity: 200,
      rows: [],
    },
  ],
};

const SAMPLE_AVAILABILITY: Readonly<Record<string, BlockAvailabilitySummary>> = {
  "KUZEY-101": { availableCount: 40, totalSeats: 50 },
  "VIP-101": { availableCount: 2, totalSeats: 20 },
  "GUNEY-GA": { availableCount: 0, totalSeats: 200 },
};

describe("StadiumOverviewSvg (Zoom 1 İnteraktif SVG Harita)", () => {
  it("saha, blok poligonları ve tribün sekmeli erişilebilir blok listesini çizer", () => {
    render(
      <StadiumOverviewSvg
        layout={TEST_LAYOUT}
        blockAvailability={SAMPLE_AVAILABILITY}
        onSelectBlock={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("group", { name: "RAMS Park tribün ve blok haritası" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("stadium-pitch")).toBeInTheDocument();

    const svgMap = screen.getByRole("group", {
      name: "RAMS Park tribün ve blok haritası",
    });
    expect(
      within(svgMap).getByRole("button", { name: /Kuzey Alt 101/i }),
    ).toBeInTheDocument();
    expect(
      within(svgMap).getByRole("button", { name: /VIP Loca 101/i }),
    ).toBeInTheDocument();
    expect(
      within(svgMap).getByRole("button", { name: /Güney Kale Arkası/i }),
    ).toBeInTheDocument();

    expect(screen.getByRole("tab", { name: /Tümü \(3\)/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /VIP \(1\)/ })).toBeInTheDocument();
  });

  it("müsait blok poligonuna tıklama ve klavye Enter/Space ile onSelectBlock tetikler", async () => {
    const user = userEvent.setup();
    const onSelectBlock = vi.fn();

    render(
      <StadiumOverviewSvg
        layout={TEST_LAYOUT}
        blockAvailability={SAMPLE_AVAILABILITY}
        onSelectBlock={onSelectBlock}
      />,
    );

    const svgMap = screen.getByRole("group", {
      name: "RAMS Park tribün ve blok haritası",
    });
    const kuzeyPolygon = within(svgMap).getByRole("button", {
      name: /Kuzey Alt 101/i,
    });
    const vipPolygon = within(svgMap).getByRole("button", {
      name: /VIP Loca 101/i,
    });

    await user.click(kuzeyPolygon);
    expect(onSelectBlock).toHaveBeenCalledWith("KUZEY-101");

    vipPolygon.focus();
    await user.keyboard("{Enter}");
    expect(onSelectBlock).toHaveBeenCalledWith("VIP-101");

    kuzeyPolygon.focus();
    await user.keyboard(" ");
    expect(onSelectBlock).toHaveBeenCalledTimes(3);
  });

  it("hover ve focus anında sabit önizleme kartını fiyat aralığı ve kalan kapasiteyle günceller", async () => {
    const user = userEvent.setup();

    render(
      <StadiumOverviewSvg
        layout={TEST_LAYOUT}
        blockAvailability={SAMPLE_AVAILABILITY}
        onSelectBlock={vi.fn()}
      />,
    );

    const svgMap = screen.getByRole("group", {
      name: "RAMS Park tribün ve blok haritası",
    });
    const preview = screen.getByTestId("stadium-block-preview");

    const vipPolygon = within(svgMap).getByRole("button", {
      name: /VIP Loca 101/i,
    });
    await user.hover(vipPolygon);

    expect(within(preview).getByText("VIP Loca 101")).toBeInTheDocument();
    expect(within(preview).getByText("VIP-101")).toBeInTheDocument();
    expect(within(preview).getByText("₺3.200 – ₺4.500")).toBeInTheDocument();
    expect(within(preview).getByText("2 / 20")).toBeInTheDocument();
    expect(within(preview).getByText("Son Koltuklar")).toBeInTheDocument();

    await user.unhover(vipPolygon);
    const kuzeyPolygon = within(svgMap).getByRole("button", {
      name: /Kuzey Alt 101/i,
    });
    fireEvent.focus(kuzeyPolygon);

    expect(within(preview).getByText("Kuzey Alt 101")).toBeInTheDocument();
    expect(within(preview).getByText("₺950")).toBeInTheDocument();
    expect(within(preview).getByText("40 / 50")).toBeInTheDocument();
  });

  it("sıfır müsaitlikteki bloğu taralı desen ve aria-disabled ile işaretler; tıklama/Enter'ı engeller ama önizlemeye izin verir", async () => {
    const user = userEvent.setup();
    const onSelectBlock = vi.fn();

    render(
      <StadiumOverviewSvg
        layout={TEST_LAYOUT}
        blockAvailability={SAMPLE_AVAILABILITY}
        onSelectBlock={onSelectBlock}
      />,
    );

    const svgMap = screen.getByRole("group", {
      name: "RAMS Park tribün ve blok haritası",
    });
    const soldOutGroup = within(svgMap).getByRole("button", {
      name: /Güney Kale Arkası/i,
    });

    expect(soldOutGroup).toHaveAttribute("aria-disabled", "true");
    expect(soldOutGroup).toHaveAttribute("data-availability-state", "sold-out");

    const polygonEl = soldOutGroup.querySelector("polygon");
    expect(polygonEl?.getAttribute("fill")).toMatch(/^url\(#stadium-sold-hatch-/);

    await user.click(soldOutGroup);
    soldOutGroup.focus();
    await user.keyboard("{Enter}");
    expect(onSelectBlock).not.toHaveBeenCalled();

    const preview = screen.getByTestId("stadium-block-preview");
    expect(within(preview).getByText("Güney Kale Arkası")).toBeInTheDocument();
    expect(within(preview).getByText("Tükendi")).toBeInTheDocument();
    expect(within(preview).getByText("0 / 200")).toBeInTheDocument();
  });

  it("tribün filtre sekmeleri sağdaki listeyi süzer ve listeden blok seçimi çalışır", async () => {
    const user = userEvent.setup();
    const onSelectBlock = vi.fn();

    render(
      <StadiumOverviewSvg
        layout={TEST_LAYOUT}
        blockAvailability={SAMPLE_AVAILABILITY}
        selectedBlockCode="KUZEY-101"
        onSelectBlock={onSelectBlock}
      />,
    );

    const vipTab = screen.getByRole("tab", { name: /VIP \(1\)/ });
    await user.click(vipTab);
    expect(vipTab).toHaveAttribute("aria-selected", "true");

    const sidebarListButton = screen.getAllByRole("button", {
      name: /VIP Loca 101/i,
    })[1]!;
    await user.click(sidebarListButton);
    expect(onSelectBlock).toHaveBeenCalledWith("VIP-101");
  });

  it("disabled=true iken tüm blok seçimlerini kilitler", async () => {
    const user = userEvent.setup();
    const onSelectBlock = vi.fn();

    render(
      <StadiumOverviewSvg
        layout={TEST_LAYOUT}
        blockAvailability={SAMPLE_AVAILABILITY}
        disabled
        readOnlyNotice="Satış kapalı"
        onSelectBlock={onSelectBlock}
      />,
    );

    expect(screen.getByText("Satış kapalı")).toBeInTheDocument();
    const svgMap = screen.getByRole("group", {
      name: "RAMS Park tribün ve blok haritası",
    });
    const kuzeyPolygon = within(svgMap).getByRole("button", {
      name: /Kuzey Alt 101/i,
    });
    await user.click(kuzeyPolygon);
    expect(onSelectBlock).not.toHaveBeenCalled();
  });
});
