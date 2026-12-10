import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge, type BadgeVariant } from "../Badge";

describe("Badge", () => {
  const VARIANT_CASES: ReadonlyArray<{
    variant: BadgeVariant;
    label: string;
  }> = [
    { variant: "default", label: "29. Hafta" },
    { variant: "brand", label: "Derbi" },
    { variant: "available", label: "Müsait" },
    { variant: "selected", label: "Seçili" },
    { variant: "locked", label: "Kilitli (10 dk)" },
    { variant: "sold", label: "Satıldı" },
    { variant: "blocked", label: "Kapalı / Tampon" },
    { variant: "verified", label: "Onaylı Kulüp" },
    { variant: "suspended", label: "Askıya Alındı" },
    { variant: "info", label: "Bilgi" },
    { variant: "warning", label: "Son 2 Dakika" },
    { variant: "danger", label: "İptal Edildi" },
  ];

  it("varsayılan varyant ile metin içeriğini render eder ve ikonu ekran okuyucudan gizler", () => {
    const { container } = render(<Badge>Trendyol Süper Lig</Badge>);

    expect(screen.getByText("Trendyol Süper Lig")).toBeInTheDocument();

    const icon = container.querySelector("svg");
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it.each(VARIANT_CASES)(
    "$variant varyantı için '$label' metnini ve gizli dekoratif SVG ikonunu render eder",
    ({ variant, label }) => {
      const { container } = render(<Badge variant={variant}>{label}</Badge>);

      expect(screen.getByText(label)).toBeInTheDocument();

      const icon = container.querySelector("svg");
      expect(icon).not.toBeNull();
      expect(icon).toHaveAttribute("aria-hidden", "true");
    },
  );
});
