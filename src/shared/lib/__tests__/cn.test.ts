import { describe, expect, it } from "vitest";
import { cn } from "../cn";

describe("cn", () => {
  it("koşullu falsy değerleri temizleyip geçerli sınıfları birleştirir", () => {
    const isSelected = false;
    const isActive = true;

    expect(
      cn(
        "rounded-lg",
        isActive && "font-medium",
        isSelected && "bg-brand",
        undefined,
        null,
        false,
        "",
      ),
    ).toBe("rounded-lg font-medium");
  });

  it("clsx nesne ve iç içe dizi söz dizimlerini destekler", () => {
    expect(
      cn(
        ["inline-flex", ["items-center", false && "hidden"]],
        {
          "bg-brand": true,
          "text-white": true,
          "opacity-50": false,
        },
      ),
    ).toBe("inline-flex items-center bg-brand text-white");
  });

  it("çakışan Tailwind spacing ve tipografi sınıflarında son geleni seçer", () => {
    expect(cn("px-4 py-2", "px-2")).toBe("py-2 px-2");
    expect(cn("text-sm font-normal", "text-lg font-semibold")).toBe(
      "text-lg font-semibold",
    );
  });

  it("semantik tasarım token çakışmalarını doğru biçimde çözer", () => {
    expect(cn("bg-brand text-white", "bg-surface text-ink")).toBe(
      "bg-surface text-ink",
    );
    expect(
      cn(
        "focus-visible:ring-2 focus-visible:ring-focus",
        "focus-visible:ring-white focus-visible:ring-offset-matchday",
      ),
    ).toBe(
      "focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-matchday",
    );
  });

  it("çakışmayan özel yardımcı sınıfları korur ve boş girdide boş string döner", () => {
    expect(cn("tabular-data", "text-sm", "text-ink")).toBe(
      "tabular-data text-sm text-ink",
    );
    expect(cn(undefined, null, false)).toBe("");
  });
});
