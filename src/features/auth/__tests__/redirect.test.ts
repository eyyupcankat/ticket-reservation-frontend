import { describe, expect, it } from "vitest";
import { buildLoginRedirectUrl, sanitizeNextPath } from "../lib/redirect";

describe("redirect (Open Redirect Koruması)", () => {
  it("geçerli dahili yolları query ve hash ile birlikte korur", () => {
    expect(sanitizeNextPath("/tickets")).toBe("/tickets");
    expect(sanitizeNextPath("/matches/123?tab=seats#north")).toBe(
      "/matches/123?tab=seats#north",
    );
    expect(sanitizeNextPath("  /profile  ")).toBe("/profile");
  });

  it("harici URL, çift eğik çizgi, ters eğik çizgi ve tehlikeli şemaları reddedip fallback döner", () => {
    expect(sanitizeNextPath(null)).toBe("/");
    expect(sanitizeNextPath(undefined)).toBe("/");
    expect(sanitizeNextPath("")).toBe("/");
    expect(sanitizeNextPath("   ")).toBe("/");
    expect(sanitizeNextPath("https://evil.example/phish")).toBe("/");
    expect(sanitizeNextPath("http://localhost:3000/tickets")).toBe("/");
    expect(sanitizeNextPath("//evil.example/phish")).toBe("/");
    expect(sanitizeNextPath("/\\evil.example")).toBe("/");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeNextPath("profile")).toBe("/");
    expect(sanitizeNextPath("/tickets\nLocation: evil")).toBe("/");
  });

  it("buildLoginRedirectUrl korumalı yollar için güvenli next parametresi üretir", () => {
    expect(buildLoginRedirectUrl("/organizer/matches", "?status=DRAFT")).toBe(
      "/login?next=%2Forganizer%2Fmatches%3Fstatus%3DDRAFT",
    );
    expect(buildLoginRedirectUrl("/")).toBe("/login");
    expect(buildLoginRedirectUrl("/login")).toBe("/login");
    expect(buildLoginRedirectUrl("//evil.example")).toBe("/login");
  });
});
