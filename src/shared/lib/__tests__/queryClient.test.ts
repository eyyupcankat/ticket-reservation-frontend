import { describe, expect, it } from "vitest";
import { ApiClientError } from "@/shared/api";
import { createAppQueryClient, shouldRetryQuery } from "../queryClient";

describe("queryClient retry politikası", () => {
  it.each([400, 401, 403, 404, 409, 422, 429])(
    "HTTP %i istemci hatasında asla otomatik retry yapmaz",
    (status) => {
      const error = new ApiClientError({
        status,
        errorCode: `HTTP_${status}`,
        rawMessage: "Client error",
        path: "/api/v1/events",
      });

      expect(shouldRetryQuery(0, error)).toBe(false);
    },
  );

  it("5xx sunucu ve ağ (status=0) hatalarında en fazla 1 kez retry yapar", () => {
    const serverError = new ApiClientError({
      status: 503,
      errorCode: "PAYMENT_GATEWAY_UNAVAILABLE",
      rawMessage: "Service unavailable",
      path: "/api/v1/events",
    });
    const networkError = ApiClientError.network("/api/v1/events");

    expect(shouldRetryQuery(0, serverError)).toBe(true);
    expect(shouldRetryQuery(1, serverError)).toBe(false);

    expect(shouldRetryQuery(0, networkError)).toBe(true);
    expect(shouldRetryQuery(1, networkError)).toBe(false);
  });

  it("createAppQueryClient varsayılan staleTime, mutation retry=false ve networkMode=always ayarlarını uygular", () => {
    const client = createAppQueryClient();
    const defaults = client.getDefaultOptions();

    expect(defaults.queries?.staleTime).toBe(30_000);
    expect(defaults.queries?.refetchOnWindowFocus).toBe(false);
    expect(defaults.mutations?.retry).toBe(false);
    expect(defaults.mutations?.networkMode).toBe("always");
  });
});
