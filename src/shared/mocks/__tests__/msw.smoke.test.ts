import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { TEST_API_BASE_URL, wrapControllerResponse } from "../handlers";
import { server } from "../server";

describe("MSW Test Altyapısı (Smoke Tests)", () => {
  it("sağlık ucunu ControllerResponse zarfıyla yakalar", async () => {
    const response = await fetch(`${TEST_API_BASE_URL}/api/v1/health`);
    const body = (await response.json()) as {
      status: number;
      payload: { status: string; service: string };
      timestamp: number;
    };

    expect(response.status).toBe(200);
    expect(body.status).toBe(200);
    expect(body.payload).toEqual({
      status: "UP",
      service: "ticket-reservation-ecosystem",
    });
    expect(typeof body.timestamp).toBe("number");
  });

  it("örnek Süper Lig maç listesini PageResponse formatında döner", async () => {
    const response = await fetch(`${TEST_API_BASE_URL}/api/v1/events`);
    const body = (await response.json()) as {
      status: number;
      payload: {
        content: Array<{ name: string; venueName: string }>;
        totalElements: number;
      };
    };

    expect(response.status).toBe(200);
    expect(body.payload.totalElements).toBe(1);
    expect(body.payload.content[0]?.name).toBe("Galatasaray - Fenerbahçe");
    expect(body.payload.content[0]?.venueName).toBe("RAMS Park");
  });

  it("test içi server.use override'ını uygular", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/health`, () =>
        HttpResponse.json(wrapControllerResponse({ status: "MAINTENANCE" }), {
          status: 503,
        }),
      ),
    );

    const response = await fetch(`${TEST_API_BASE_URL}/api/v1/health`);
    expect(response.status).toBe(503);
  });

  it("bir önceki testteki override'ı otomatik sıfırlar (izolasyon doğrulaması)", async () => {
    const response = await fetch(`${TEST_API_BASE_URL}/api/v1/health`);
    expect(response.status).toBe(200);
  });
});
