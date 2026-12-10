import { describe, expect, it } from "vitest";
import {
  findStadiumVisual,
  formatCountTr,
  formatTryCurrency,
  getClubColors,
  STADIUM_CATALOG,
} from "../stadiumCatalog";

describe("stadiumCatalog", () => {
  it("4 gerçek Süper Lig stadyumunun tamamını yerel yol ve açık lisans bilgisiyle tanımlar", () => {
    expect(STADIUM_CATALOG).toHaveLength(4);

    for (const stadium of STADIUM_CATALOG) {
      expect(stadium.imageSrc.startsWith("/images/stadiums/")).toBe(true);
      expect(stadium.imageSrc.endsWith(".jpg")).toBe(true);
      expect(stadium.attribution.author.length).toBeGreaterThan(0);
      expect(stadium.attribution.license).toMatch(/^CC BY/);
      expect(stadium.attribution.sourceUrl).toContain("commons.wikimedia.org");
    }
  });

  it("Türkçe karakter ve takma ad farklarına rağmen stadyumu doğru eşleştirir", () => {
    expect(findStadiumVisual("RAMS Park")?.slug).toBe("rams-park");
    expect(findStadiumVisual("Ali Sami Yen Spor Kompleksi")?.slug).toBe(
      "rams-park",
    );
    expect(findStadiumVisual("Fenerbahçe Şükrü Saracoğlu")?.slug).toBe(
      "ulker-stadyumu",
    );
    expect(findStadiumVisual("Beşiktaş Park")?.slug).toBe("tupras-stadyumu");
    expect(findStadiumVisual("Şenol Güneş Spor Kompleksi")?.slug).toBe(
      "papara-park",
    );
    expect(findStadiumVisual("Bilinmeyen Stadyum")).toBeUndefined();
    expect(findStadiumVisual(null)).toBeUndefined();
  });

  it("kulüp kodu veya takım adıyla doğru renk çiftini döner, bilinmeyende güvenli varsayılan verir", () => {
    expect(getClubColors("GS")).toEqual({
      code: "GS",
      primary: "#A90432",
      secondary: "#FDB912",
    });
    expect(getClubColors("Fenerbahçe").code).toBe("FB");
    expect(getClubColors("Göztepe").code).toBe("GÖZ");
    expect(getClubColors("GÖZ").code).toBe("GÖZ");
    expect(getClubColors("Bilinmeyen Kulüp").code).toBe("SL");
    expect(getClubColors(undefined).code).toBe("SL");
  });

  it("fiyat ve kapasite değerlerini Türkçe binlik ayraçla formatlar", () => {
    expect(formatTryCurrency(1450)).toBe("₺1.450");
    expect(formatTryCurrency(850)).toBe("₺850");
    expect(formatCountTr(52600)).toBe("52.600");
  });
});
