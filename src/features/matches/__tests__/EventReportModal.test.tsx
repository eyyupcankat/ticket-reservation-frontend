import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/features/auth";
import { defaultTokenStorage } from "@/shared/api";
import { ToastProvider } from "@/shared/components/ui";
import {
  DEFAULT_MOCK_EVENT,
  DEFAULT_MOCK_VENUE,
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { EventResponseDto, Role, UserResponseDto } from "@/shared/types";
import { EventReportModal } from "../components/EventReportModal";
import { MatchDetailView } from "../components/MatchDetailView";
import { REPORT_REASON_OPTIONS } from "../schemas/matchSchemas";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const VALID_EVENT_ID = DEFAULT_MOCK_EVENT.id;

function createUserFixture(role: Role): UserResponseDto {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    email: `${role.toLowerCase()}@superlig.test`,
    name: `Test ${role}`,
    phoneNumber: "+905551234567",
    role,
    isVerified: true,
    isSuspended: false,
    subMerchantType: null,
    identityMasked: null,
    ibanMasked: null,
    isPayoutFrozen: false,
    createdAt: "2026-12-01T10:00:00",
    updatedAt: "2026-12-01T10:00:00",
  };
}

function createPublishedEventFixture(
  overrides: Partial<EventResponseDto> = {},
): EventResponseDto {
  return {
    ...DEFAULT_MOCK_EVENT,
    eventDetails: {
      doorsOpenTime: DEFAULT_MOCK_EVENT.eventDetails.doorsOpenTime,
      guidelines: [...DEFAULT_MOCK_EVENT.eventDetails.guidelines],
      extraAttributes: {
        ...DEFAULT_MOCK_EVENT.eventDetails.extraAttributes,
      },
    },
    status: "PUBLISHED",
    ...overrides,
  };
}

function authenticateAs(role: Role) {
  useAuthStore.getState().markAuthenticated({
    accessToken: `test-${role.toLowerCase()}-jwt`,
    refreshToken: `test-${role.toLowerCase()}-refresh`,
  });

  server.use(
    http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () => {
      return HttpResponse.json(wrapControllerResponse(createUserFixture(role)), {
        status: 200,
      });
    }),
  );
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function renderReportModal(
  props: Partial<{
    eventId: string;
    eventName: string;
    eventStatus: EventResponseDto["status"];
  }> = {},
) {
  const queryClient = createTestQueryClient();
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <EventReportModal
            eventId={props.eventId ?? VALID_EVENT_ID}
            eventName={props.eventName ?? DEFAULT_MOCK_EVENT.name}
            eventStatus={props.eventStatus ?? "PUBLISHED"}
          />
        </ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

function renderMatchDetailWithAuth() {
  const queryClient = createTestQueryClient();
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MatchDetailView eventId={VALID_EVENT_ID} />
        </ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("EventReportModal (Topluluk Şikayet / Fraud Bildirimi)", () => {
  beforeEach(() => {
    mockPush.mockReset();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
    useAuthStore.getState().hydrateFromStorage();
  });

  afterEach(() => {
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("anonim ziyaretçi 'Etkinliği Bildir' butonuna tıkladığında /login?next=/matches/[id] yoluna yönlendirilir", async () => {
    const user = userEvent.setup();
    renderReportModal();

    const trigger = await screen.findByRole("button", {
      name: "Etkinliği Bildir",
    });
    expect(trigger).toBeEnabled();

    await user.click(trigger);

    expect(mockPush).toHaveBeenCalledWith(
      `/login?next=${encodeURIComponent(`/matches/${VALID_EVENT_ID}`)}`,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("ORGANIZER oturumunda buton pasif görünür, bilgi notu sunulur ve modal açılmaz", async () => {
    authenticateAs("ORGANIZER");
    renderReportModal();

    expect(
      await screen.findByText(
        "Organizatör hesapları etkinlik bildiriminde bulunamaz.",
      ),
    ).toBeInTheDocument();

    const trigger = screen.getByRole("button", { name: "Etkinliği Bildir" });
    expect(trigger).toBeDisabled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("DRAFT durumda hiç render edilmez; PUBLISHED, SUSPENDED, CANCELLED ve COMPLETED durumlarında görünür", () => {
    const { rerender } = render(
      <QueryClientProvider client={createTestQueryClient()}>
        <ToastProvider>
          <EventReportModal
            eventId={VALID_EVENT_ID}
            eventName={DEFAULT_MOCK_EVENT.name}
            eventStatus="DRAFT"
          />
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(
      screen.queryByRole("button", { name: "Etkinliği Bildir" }),
    ).not.toBeInTheDocument();

    for (const status of [
      "PUBLISHED",
      "SUSPENDED",
      "CANCELLED",
      "COMPLETED",
    ] as const) {
      rerender(
        <QueryClientProvider client={createTestQueryClient()}>
          <ToastProvider>
            <EventReportModal
              eventId={VALID_EVENT_ID}
              eventName={DEFAULT_MOCK_EVENT.name}
              eventStatus={status}
            />
          </ToastProvider>
        </QueryClientProvider>,
      );

      expect(
        screen.getByRole("button", { name: "Etkinliği Bildir" }),
      ).toBeInTheDocument();
    }
  });

  it("5 nedeni (OTHER dahil) sunar; boş neden, 10 karakter altı ve 1000 karakter üstü açıklamayı ağ çağrısı yapmadan Zod ile engeller", async () => {
    const user = userEvent.setup();
    let apiCalled = false;

    authenticateAs("USER");
    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}/reports`, () => {
        apiCalled = true;
        return HttpResponse.json(wrapControllerResponse({}, 201), {
          status: 201,
        });
      }),
    );

    renderReportModal();

    const trigger = await screen.findByRole("button", {
      name: "Etkinliği Bildir",
    });
    await waitFor(() => expect(trigger).toBeEnabled());
    await user.click(trigger);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    for (const option of REPORT_REASON_OPTIONS) {
      expect(screen.getByText(option.label)).toBeInTheDocument();
    }

    // Boş gönderim
    await user.click(screen.getByRole("button", { name: "Bildirimi Gönder" }));
    expect(
      await screen.findByText("Lütfen bir bildirim nedeni seçin."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Açıklama en az 10 karakter olmalıdır."),
    ).toBeInTheDocument();
    expect(apiCalled).toBe(false);

    // OTHER seç + yalnızca boşluk / kısa metin
    await user.click(
      screen.getByRole("radio", { name: /Diğer Güvenlik Bildirimi/ }),
    );
    const textarea = screen.getByLabelText(/Açıklama/);
    await user.type(textarea, "   kısa   ");
    expect(screen.getByText("4 / 1000")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Bildirimi Gönder" }));
    expect(
      await screen.findByText("Açıklama en az 10 karakter olmalıdır."),
    ).toBeInTheDocument();
    expect(apiCalled).toBe(false);

    // 1001 karakter
    await user.clear(textarea);
    await user.click(textarea);
    await user.paste("a".repeat(1001));
    expect(screen.getByText("1001 / 1000")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Bildirimi Gönder" }));
    expect(
      await screen.findByText("Açıklama en fazla 1000 karakter olabilir."),
    ).toBeInTheDocument();
    expect(apiCalled).toBe(false);
  });

  it("5. doğrulanmış biletli şikayette (verifiedBuyer: true) Toast gösterir, isPending kilidini uygular ve MatchDetailView'ı SUSPENDED bandına günceller", async () => {
    const user = userEvent.setup();
    let eventStatus: EventResponseDto["status"] = "PUBLISHED";
    const reportGate: { resolve: (() => void) | null } = { resolve: null };
    let capturedBody: unknown = null;

    authenticateAs("USER");

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}`, () => {
        return HttpResponse.json(
          wrapControllerResponse(createPublishedEventFixture({ status: eventStatus })),
          { status: 200 },
        );
      }),
      http.get(
        `${TEST_API_BASE_URL}/api/v1/venues/${DEFAULT_MOCK_VENUE.id}`,
        () => {
          return HttpResponse.json(wrapControllerResponse(DEFAULT_MOCK_VENUE), {
            status: 200,
          });
        },
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/seats/available-count`, () => {
        return HttpResponse.json(wrapControllerResponse(920), { status: 200 });
      }),
      http.post(
        `${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}/reports`,
        async ({ request }) => {
          capturedBody = await request.json();
          await new Promise<void>((resolve) => {
            reportGate.resolve = resolve;
          });
          eventStatus = "SUSPENDED";
          return HttpResponse.json(
            wrapControllerResponse(
              {
                id: "77777777-7777-4777-8777-777777777777",
                eventId: VALID_EVENT_ID,
                reporterId: "44444444-4444-4444-8444-444444444444",
                reason: "ORGANIZER_FRAUD",
                description:
                  "Resmi kulüp bilet kanallarıyla çelişen fiyatlandırma var.",
                status: "PENDING",
                verifiedBuyer: true,
                createdAt: "2026-12-11T10:05:00",
                updatedAt: "2026-12-11T10:05:00",
              },
              201,
            ),
            { status: 201 },
          );
        },
      ),
    );

    renderMatchDetailWithAuth();

    expect(
      await screen.findByRole("link", { name: "Tribünden Koltuk Seç" }),
    ).toBeInTheDocument();

    const trigger = screen.getByRole("button", { name: "Etkinliği Bildir" });
    await waitFor(() => expect(trigger).toBeEnabled());
    await user.click(trigger);

    await user.click(
      screen.getByRole("radio", { name: /Organizatör Dolandırıcılığı Şüphesi/ }),
    );
    await user.type(
      screen.getByLabelText(/Açıklama/),
      "Resmi kulüp bilet kanallarıyla çelişen fiyatlandırma var.",
    );

    await user.click(screen.getByRole("button", { name: "Bildirimi Gönder" }));

    // isPending sırasında çift tıklama kilidi aktif
    const loadingButton = await screen.findByRole("button", {
      name: "Gönderiliyor...",
    });
    expect(loadingButton).toBeDisabled();
    expect(screen.getByRole("button", { name: "Vazgeç" })).toBeDisabled();

    reportGate.resolve?.();

    expect(
      await screen.findByText("Doğrulanmış Biletli Bildirim Alındı"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    expect(capturedBody).toEqual({
      reason: "ORGANIZER_FRAUD",
      description: "Resmi kulüp bilet kanallarıyla çelişen fiyatlandırma var.",
    });

    // Oturum içi gönderim sonrası buton pasifleşir
    const sentButton = screen.getByRole("button", {
      name: "Bildirim Gönderildi",
    });
    expect(sentButton).toBeDisabled();

    // Cache invalidation sonrası SUSPENDED kırmızı uyarı bandı belirir ve koltuk seçimi kilitlenir
    const suspendedTitle = await screen.findByText(
      "Karşılaşma güvenlik incelemesi nedeniyle askıya alındı",
    );
    const suspendedBanner =
      suspendedTitle.closest<HTMLElement>('[role="alert"]');
    expect(suspendedBanner).toBeInTheDocument();
    if (suspendedBanner) {
      expect(
        within(suspendedBanner).queryByRole("button", {
          name: "Bildirimi kapat",
        }),
      ).not.toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", { name: "Koltuk Seçimi Kapalı" }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("link", { name: "Tribünden Koltuk Seç" }),
    ).not.toBeInTheDocument();
  });

  it("biletsiz USER bildiriminde (verifiedBuyer: false) standart moderasyon Toast mesajı gösterir", async () => {
    const user = userEvent.setup();
    authenticateAs("USER");

    server.use(
      http.post(
        `${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}/reports`,
        () => {
          return HttpResponse.json(
            wrapControllerResponse(
              {
                id: "88888888-8888-4888-8888-888888888888",
                eventId: VALID_EVENT_ID,
                reporterId: "44444444-4444-4444-8444-444444444444",
                reason: "VENUE_MISMATCH",
                description: "Maç farklı bir statta oynanacak görünüyor.",
                status: "PENDING",
                verifiedBuyer: false,
                createdAt: "2026-12-11T10:10:00",
                updatedAt: "2026-12-11T10:10:00",
              },
              201,
            ),
            { status: 201 },
          );
        },
      ),
    );

    renderReportModal();

    const trigger = await screen.findByRole("button", {
      name: "Etkinliği Bildir",
    });
    await waitFor(() => expect(trigger).toBeEnabled());
    await user.click(trigger);

    await user.click(
      screen.getByRole("radio", { name: /Hatalı Stadyum \/ Konum Bilgisi/ }),
    );
    await user.type(
      screen.getByLabelText(/Açıklama/),
      "Maç farklı bir statta oynanacak görünüyor.",
    );
    await user.click(screen.getByRole("button", { name: "Bildirimi Gönder" }));

    expect(await screen.findByText("Bildiriminiz İletildi")).toBeInTheDocument();
    expect(
      screen.getByText(/moderasyon kuyruğuna eklendi/i),
    ).toBeInTheDocument();
  });

  it.each([
    {
      name: "409 EVENT_ALREADY_REPORTED ('8000')",
      status: 409,
      errorCode: "8000",
      message: "You have already reported event with id '...'.",
      expectedText: "Bu karşılaşma için daha önce bildirimde bulundunuz.",
    },
    {
      name: "403 ACCESS_DENIED ('1005')",
      status: 403,
      errorCode: "1005",
      message: "You do not have permission to access this resource.",
      expectedText: "Bu etkinlik için bildirim gönderme yetkiniz bulunmuyor.",
    },
    {
      name: "403 ACCOUNT_SUSPENDED ('1011')",
      status: 403,
      errorCode: "1011",
      message: "Account has been suspended.",
      expectedText: "Hesabınız güvenlik nedeniyle geçici olarak askıya alınmıştır.",
    },
    {
      name: "429 TOO_MANY_REQUESTS ('1012')",
      status: 429,
      errorCode: "1012",
      message: "Too many requests. Please try again in 45 seconds.",
      expectedText:
        "Çok fazla istek gönderdiniz. Lütfen kısa bir süre bekleyip tekrar deneyin.",
    },
    {
      name: "503 SERVICE_UNAVAILABLE ('1021')",
      status: 503,
      errorCode: "1021",
      message: "Service is temporarily unavailable.",
      expectedText:
        "Hizmet geçici olarak kullanılamıyor. Lütfen birkaç dakika sonra tekrar deneyin.",
    },
  ])(
    "$name backend hatasını modal içinde açık Alert olarak gösterir",
    async ({ status, errorCode, message, expectedText }) => {
      const user = userEvent.setup();
      authenticateAs("USER");

      server.use(
        http.post(
          `${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}/reports`,
          () => {
            return HttpResponse.json(
              {
                status,
                errorCode,
                message,
                path: `/api/v1/events/${VALID_EVENT_ID}/reports`,
                timestamp: "2026-12-11T10:15:00",
              },
              { status },
            );
          },
        ),
      );

      renderReportModal();

      const trigger = await screen.findByRole("button", {
        name: "Etkinliği Bildir",
      });
      await waitFor(() => expect(trigger).toBeEnabled());
      await user.click(trigger);

      await user.click(
        screen.getByRole("radio", { name: /Sahte veya Gerçek Dışı Maç/ }),
      );
      await user.type(
        screen.getByLabelText(/Açıklama/),
        "Resmi kulüp fikstüründe böyle bir maç yer almıyor.",
      );
      await user.click(
        screen.getByRole("button", { name: "Bildirimi Gönder" }),
      );

      expect(await screen.findByText("Bildirim Gönderilemedi")).toBeInTheDocument();
      expect(screen.getByText(expectedText)).toBeInTheDocument();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    },
  );

  it("backend 400 Map<String, List<String>> alan hatalarını doğrudan form alanlarına bağlar", async () => {
    const user = userEvent.setup();
    authenticateAs("USER");

    server.use(
      http.post(
        `${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}/reports`,
        () => {
          return HttpResponse.json(
            {
              status: 400,
              errorCode: "BAD_REQUEST",
              message: {
                reason: ["Report reason is required"],
                description: ["Description cannot exceed 1000 characters"],
              },
              path: `/api/v1/events/${VALID_EVENT_ID}/reports`,
              timestamp: "2026-12-11T10:20:00",
            },
            { status: 400 },
          );
        },
      ),
    );

    renderReportModal();

    const trigger = await screen.findByRole("button", {
      name: "Etkinliği Bildir",
    });
    await waitFor(() => expect(trigger).toBeEnabled());
    await user.click(trigger);

    await user.click(
      screen.getByRole("radio", { name: /Sahte veya Gerçek Dışı Maç/ }),
    );
    await user.type(
      screen.getByLabelText(/Açıklama/),
      "Resmi kulüp fikstüründe böyle bir maç yer almıyor.",
    );
    await user.click(screen.getByRole("button", { name: "Bildirimi Gönder" }));

    expect(
      await screen.findByText("Report reason is required"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Description cannot exceed 1000 characters"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Lütfen formdaki hatalı alanları kontrol edip tekrar deneyin.",
      ),
    ).toBeInTheDocument();
  });
});
