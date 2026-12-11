import { describe, expect, it } from "vitest";
import {
  ApiClientError,
  isApiErrorPayload,
  mapApiErrorToUserMessage,
} from "../apiError";

describe("ApiClientError & mapApiErrorToUserMessage", () => {
  const knownErrorCases: ReadonlyArray<{
    errorCode: string;
    status: number;
    expectedSnippet: string;
  }> = [
    {
      errorCode: "SEAT_ALREADY_LOCKED",
      status: 409,
      expectedSnippet: "başka bir taraftar tarafından kilitlendi",
    },
    {
      errorCode: "TICKET_PURCHASE_IN_PROGRESS",
      status: 409,
      expectedSnippet: "ödeme işlemi halihazırda devam ediyor",
    },
    {
      errorCode: "ORGANIZER_KYC_REQUIRED",
      status: 403,
      expectedSnippet: "KYC doğrulamanızı",
    },
    {
      errorCode: "ORGANIZER_PAYOUT_FROZEN",
      status: 403,
      expectedSnippet: "hakediş ödemeleri güvenlik nedeniyle dondurulmuştur",
    },
    {
      errorCode: "VENUE_SCHEDULE_CONFLICT",
      status: 409,
      expectedSnippet: "başka bir etkinlik bulunuyor",
    },
    {
      errorCode: "IDEMPOTENCY_KEY_REQUIRED",
      status: 400,
      expectedSnippet: "Idempotency-Key",
    },
    {
      errorCode: "IDEMPOTENCY_PAYLOAD_MISMATCH",
      status: 409,
      expectedSnippet: "Aynı işlem anahtarıyla farklı bilgi",
    },
    {
      errorCode: "TICKET_ALREADY_USED",
      status: 409,
      expectedSnippet: "turnikesinde daha önce kullanılmış",
    },
    {
      errorCode: "EVENT_NOT_ACTIVE_FOR_ENTRY",
      status: 400,
      expectedSnippet: "stadyum girişi için aktif değil",
    },
    {
      errorCode: "PAYMENT_GATEWAY_UNAVAILABLE",
      status: 503,
      expectedSnippet: "Ödeme altyapısına şu anda ulaşılamıyor",
    },
    {
      errorCode: "INVALID_CREDENTIALS",
      status: 401,
      expectedSnippet: "E-posta veya şifre hatalı",
    },
    {
      errorCode: "EMAIL_ALREADY_EXISTS",
      status: 409,
      expectedSnippet: "kayıtlı bir hesap zaten bulunuyor",
    },
    {
      errorCode: "ACCOUNT_SUSPENDED",
      status: 403,
      expectedSnippet: "geçici olarak askıya alınmıştır",
    },
    {
      errorCode: "INVALID_OTP",
      status: 400,
      expectedSnippet: "Doğrulama kodu hatalı",
    },
    {
      errorCode: "OTP_EXPIRED",
      status: 400,
      expectedSnippet: "Doğrulama kodunun süresi dolmuş",
    },
    {
      errorCode: "OTP_MAX_ATTEMPTS_EXCEEDED",
      status: 429,
      expectedSnippet: "Çok fazla hatalı kod denemesi",
    },
    {
      errorCode: "OTP_COOLDOWN_ACTIVE",
      status: 429,
      expectedSnippet: "bekleme süresinin dolmasını bekleyin",
    },
    {
      errorCode: "INVALID_CURRENT_PASSWORD",
      status: 400,
      expectedSnippet: "Mevcut şifreniz hatalı",
    },
    {
      errorCode: "PASSWORD_SAME_AS_OLD",
      status: 400,
      expectedSnippet: "mevcut şifrenizle aynı olamaz",
    },
    {
      errorCode: "EMAIL_SERVICE_UNAVAILABLE",
      status: 503,
      expectedSnippet: "E-posta doğrulama servisine şu anda ulaşılamıyor",
    },
    {
      errorCode: "MAIL_DELIVERY_FAILED",
      status: 500,
      expectedSnippet: "Doğrulama e-postası gönderilemedi",
    },
    {
      errorCode: "OTP_SEND_FAILED",
      status: 500,
      expectedSnippet: "Doğrulama kodu oluşturulamadı",
    },
    {
      errorCode: "EVENT_ALREADY_REPORTED",
      status: 409,
      expectedSnippet: "daha önce bildirimde bulundunuz",
    },
    {
      errorCode: "8000",
      status: 409,
      expectedSnippet: "daha önce bildirimde bulundunuz",
    },
    {
      errorCode: "ACCESS_DENIED",
      status: 403,
      expectedSnippet: "yetkiniz bulunmuyor",
    },
    {
      errorCode: "1005",
      status: 403,
      expectedSnippet: "yetkiniz bulunmuyor",
    },
    {
      errorCode: "1011",
      status: 403,
      expectedSnippet: "askıya alınmıştır",
    },
    {
      errorCode: "1012",
      status: 429,
      expectedSnippet: "Çok fazla istek",
    },
  ];

  it.each(knownErrorCases)(
    "bilinen '$errorCode' kodunu doğru Türkçe kullanıcı mesajına eşler",
    ({ errorCode, status, expectedSnippet }) => {
      const error = ApiClientError.fromApiError({
        status,
        errorCode,
        message: "Raw backend text",
        path: "/api/v1/test",
        timestamp: "2026-12-10T17:00:00",
      });

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(ApiClientError);
      expect(error.status).toBe(status);
      expect(error.errorCode).toBe(errorCode);
      expect(mapApiErrorToUserMessage(error)).toContain(expectedSnippet);
    },
  );

  it("400 alan bazlı validasyon map'ini fieldErrors olarak ayrıştırır ve form mesajı döner", () => {
    const error = ApiClientError.fromApiError({
      status: 400,
      errorCode: "VALIDATION_ERROR",
      message: {
        email: "Geçerli bir e-posta adresi giriniz.",
        password: "Şifre en az 8 karakter olmalıdır.",
      },
      path: "/api/v1/auth/register",
      timestamp: "2026-12-10T17:00:00",
    });

    expect(error.fieldErrors).toEqual({
      email: "Geçerli bir e-posta adresi giriniz.",
      password: "Şifre en az 8 karakter olmalıdır.",
    });
    expect(mapApiErrorToUserMessage(error)).toBe(
      "Lütfen formdaki hatalı alanları kontrol edip tekrar deneyin.",
    );
  });

  it("Spring Boot MethodArgumentNotValidException Map<String, List<String>> biçimini fieldErrors olarak ayrıştırır", () => {
    const payload = {
      status: 400,
      errorCode: "BAD_REQUEST",
      message: {
        reason: ["Report reason is required"],
        description: ["Description cannot exceed 1000 characters"],
      },
      path: "/api/v1/events/11111111-1111-4111-8111-111111111111/reports",
      timestamp: "2026-12-11T10:00:00",
    };

    expect(isApiErrorPayload(payload)).toBe(true);

    const error = ApiClientError.fromApiError(payload);
    expect(error.fieldErrors).toEqual({
      reason: "Report reason is required",
      description: "Description cannot exceed 1000 characters",
    });
    expect(mapApiErrorToUserMessage(error)).toBe(
      "Lütfen formdaki hatalı alanları kontrol edip tekrar deneyin.",
    );
  });

  it("bilinmeyen errorCode taşıyan 429 (Rate Limit) yanıtında özel rate-limit mesajı döner", () => {
    const error = ApiClientError.fromApiError({
      status: 429,
      errorCode: "RATE_LIMIT_EXCEEDED",
      message: "Too many requests",
      path: "/api/v1/tickets/123/pdf",
      timestamp: "2026-12-10T17:00:00",
    });

    expect(mapApiErrorToUserMessage(error)).toContain("Çok fazla istek");
  });

  it("bilinmeyen errorCode taşıyan 503 (Redis/Altyapı kesintisi) yanıtında geçici kesinti mesajı döner", () => {
    const error = ApiClientError.fromApiError({
      status: 503,
      errorCode: "REDIS_UNAVAILABLE",
      message: "Redis connection refused",
      path: "/api/v1/seats/1/lock",
      timestamp: "2026-12-10T17:00:00",
    });

    expect(mapApiErrorToUserMessage(error)).toContain(
      "Hizmet geçici olarak kullanılamıyor",
    );
  });

  it("501 ve 502/504 durum kodlarında teknik detay sızdırmadan açıklayıcı mesaj döner", () => {
    const notImplemented = ApiClientError.fromApiError({
      status: 501,
      errorCode: "HTTP_501",
      message: "Not Implemented",
      path: "/api/v1/auth/forgot-password",
      timestamp: "2026-12-10T17:00:00",
    });
    expect(mapApiErrorToUserMessage(notImplemented)).toBe(
      "Bu özellik sunucu tarafında henüz aktif edilmemiş.",
    );

    const badGateway = ApiClientError.fromApiError({
      status: 502,
      errorCode: "HTTP_502",
      message: "Bad Gateway",
      path: "/api/v1/auth/forgot-password",
      timestamp: "2026-12-10T17:00:00",
    });
    expect(mapApiErrorToUserMessage(badGateway)).toContain(
      "Sunucu geçici olarak yanıt veremiyor",
    );
  });

  it("bilinmeyen 500 sunucu hatalarında ham teknik detayı sızdırmadan genel güvenli mesaj döner", () => {
    const error = ApiClientError.fromApiError({
      status: 500,
      errorCode: "INTERNAL_SQL_EXCEPTION",
      message: "PSQLException: relation seats does not exist",
      path: "/api/v1/events",
      timestamp: "2026-12-10T17:00:00",
    });

    const userMessage = mapApiErrorToUserMessage(error);
    expect(userMessage).toBe(
      "Beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar deneyin.",
    );
    expect(userMessage).not.toContain("PSQLException");
  });

  it("ağ kopması (NETWORK_ERROR) için bağlantı kontrol mesajı üretir", () => {
    const error = ApiClientError.network(
      "/api/v1/events",
      new TypeError("Failed to fetch"),
    );

    expect(error.status).toBe(0);
    expect(error.errorCode).toBe("NETWORK_ERROR");
    expect(mapApiErrorToUserMessage(error)).toContain("Sunucuya ulaşılamıyor");
  });

  it("isApiErrorPayload tip koruyucusu geçerli ve bozuk gövdeleri ayırt eder", () => {
    expect(
      isApiErrorPayload({
        status: 409,
        errorCode: "SEAT_ALREADY_LOCKED",
        message: "Locked",
        path: "/api/v1/seats/1/lock",
        timestamp: "2026-12-10T17:00:00",
      }),
    ).toBe(true);

    expect(
      isApiErrorPayload({
        status: 400,
        errorCode: "VALIDATION_ERROR",
        message: { email: "Geçersiz" },
        path: "/api/v1/auth/login",
        timestamp: "2026-12-10T17:00:00",
      }),
    ).toBe(true);

    expect(isApiErrorPayload(null)).toBe(false);
    expect(isApiErrorPayload({ error: "Not an ApiError" })).toBe(false);
    expect(
      isApiErrorPayload({
        status: 400,
        errorCode: "BAD",
        message: { nested: 123 },
        path: "/",
        timestamp: "2026-12-10T17:00:00",
      }),
    ).toBe(false);
  });
});
