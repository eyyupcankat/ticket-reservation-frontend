import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { createHttpClient, createMemoryTokenStorage } from "@/shared/api";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { VenueResponseDto } from "@/shared/types";
import { createVenuesApi } from "../api/venuesApi";

const SAMPLE_VENUE: VenueResponseDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Tüpraş Stadyumu",
  city: "İstanbul",
  address: "Vişnezade Mah. Dolmabahçe Cad., Beşiktaş/İstanbul",
  capacity: 42590,
  createdAt: "2026-12-01T10:00:00",
  updatedAt: "2026-12-01T10:00:00",
};

describe("venuesApi (MSW Sözleşme Testleri)", () => {
  it("getVenues public ucuna Authorization eklemez, boş filtreleri temizler ve isFirst/isLast normalize eder", async () => {
    let capturedUrl = "";
    let capturedAuth: string | null = "unexpected";

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues`, ({ request }) => {
        capturedUrl = request.url;
        capturedAuth = request.headers.get("Authorization");
        return HttpResponse.json(
          wrapControllerResponse({
            content: [SAMPLE_VENUE],
            pageNumber: 0,
            pageSize: 4,
            totalElements: 1,
            totalPages: 1,
            isFirst: true,
            isLast: true,
          }),
          { status: 200 },
        );
      }),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "jwt-token",
        refreshToken: "refresh-token",
      }),
    });
    const api = createVenuesApi(client);

    const result = await api.getVenues({
      name: "  ",
      city: "İstanbul",
      page: 0,
      size: 4,
    });

    const parsed = new URL(capturedUrl);
    expect(parsed.searchParams.get("name")).toBeNull();
    expect(parsed.searchParams.get("city")).toBe("İstanbul");
    expect(parsed.searchParams.get("size")).toBe("4");
    expect(capturedAuth).toBeNull();
    expect(result.first).toBe(true);
    expect(result.last).toBe(true);
    expect(result.content[0]?.name).toBe("Tüpraş Stadyumu");
  });

  it("getVenueById tekil stadyum detayını getirir", async () => {
    server.use(
      http.get(
        `${TEST_API_BASE_URL}/api/v1/venues/${SAMPLE_VENUE.id}`,
        () =>
          HttpResponse.json(wrapControllerResponse(SAMPLE_VENUE), {
            status: 200,
          }),
      ),
    );

    const client = createHttpClient({ baseUrl: TEST_API_BASE_URL });
    const api = createVenuesApi(client);

    const venue = await api.getVenueById(SAMPLE_VENUE.id);
    expect(venue).toEqual(SAMPLE_VENUE);
  });
});
