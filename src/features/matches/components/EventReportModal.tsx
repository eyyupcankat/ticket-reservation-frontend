"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { buildLoginRedirectUrl, useAuth } from "@/features/auth";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import { Alert, Button, Modal, useToast } from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import type { EventStatus } from "@/shared/types";
import { useCreateEventReportMutation } from "../hooks/useMatchesMutations";
import {
  eventReportSchema,
  REPORT_DESCRIPTION_MAX_LENGTH,
  REPORT_DESCRIPTION_MIN_LENGTH,
  REPORT_REASON_OPTIONS,
  type EventReportFormValues,
} from "../schemas/matchSchemas";

export interface EventReportModalProps {
  /** Şikayet edilecek karşılaşmanın UUID'si */
  eventId: string;
  /** Modal alt başlığında bağlam göstermek için karşılaşma adı */
  eventName: string;
  /** Karşılaşmanın güncel yayın durumu (`DRAFT` durumunda bildirim gizlenir) */
  eventStatus: EventStatus;
}

const REPORT_FIELD_NAMES = new Set<keyof EventReportFormValues>([
  "reason",
  "description",
]);

function isReportField(key: string): key is keyof EventReportFormValues {
  return REPORT_FIELD_NAMES.has(key as keyof EventReportFormValues);
}

/**
 * Topluluk Şikayet / Fraud Bildirimi Bileşeni (`POST /api/v1/events/{id}/reports`).
 *
 * Mimari ve Güvenlik Kuralları:
 * 1. **Etkinlik Durumu Kısıtı:** `DRAFT` durumundaki henüz yayınlanmamış maçlarda
 *    gizlenir; `PUBLISHED`, `SUSPENDED`, `CANCELLED` ve `COMPLETED` maçlarda aktiftir.
 * 2. **Kimlik Doğrulama & Rol Sınırı (`@PreAuthorize("hasAnyRole('USER', 'ADMIN')")`):**
 *    - Oturum hidrasyonu sürerken (`isHydrating`) erken yönlendirme yapılmaz.
 *    - Anonim ziyaretçi `"Etkinliği Bildir"` aksiyonuna tıkladığında
 *      `/login?next=/matches/[id]` yoluna yönlendirilir.
 *    - `ORGANIZER` rolündeki hesaplar için buton pasif gösterilir ve kısa bilgi notu
 *      sunulur (backend bu role `403 ACCESS_DENIED` döner).
 *    - `USER` / `ADMIN` oturumlarında erişilebilir `Modal` formu açılır.
 * 3. **Çift Tıklama Koruması & Cache Invalidation:**
 *    - `reportMutation.isPending` süresince form alanları ve gönder butonu kilitlenir,
 *      modalın kazara kapatılması engellenir.
 *    - Başarılı `201 Created` sonrasında `verifiedBuyer` değerine göre ayrışan `Toast`
 *      gösterilir; `["events", "detail", eventId]` cache'i invalidate edildiğinden
 *      5. doğrulanmış şikayette backend'in otomatik `SUSPENDED` geçişi anında ekrana yansır.
 */
export function EventReportModal({
  eventId,
  eventName,
  eventStatus,
}: EventReportModalProps) {
  const router = useRouter();
  const { isAuthenticated, isHydrating, hasRole } = useAuth();
  const { showToast } = useToast();
  const reportMutation = useCreateEventReportMutation();

  const descriptionId = useId();
  const descriptionHintId = useId();
  const descriptionErrorId = useId();
  const reasonErrorId = useId();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [reportedEventId, setReportedEventId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<EventReportFormValues>({
    resolver: zodResolver(eventReportSchema),
    defaultValues: {
      description: "",
    },
  });

  // React Compiler ile uyumlu abonelik için watch() yerine useWatch() kullanılır
  const selectedReason = useWatch({ control, name: "reason" });
  const descriptionValue = useWatch({ control, name: "description" }) ?? "";

  if (eventStatus === "DRAFT") {
    return null;
  }

  const isOrganizerOnly = isAuthenticated && !hasRole(["USER", "ADMIN"]);
  const hasReportedInSession = reportedEventId === eventId;
  const descriptionLength = descriptionValue.trim().length;
  const isDescriptionTooLong =
    descriptionLength > REPORT_DESCRIPTION_MAX_LENGTH;

  function handleTriggerClick() {
    if (isHydrating || isOrganizerOnly || hasReportedInSession) {
      return;
    }

    if (!isAuthenticated) {
      router.push(buildLoginRedirectUrl(`/matches/${eventId}`));
      return;
    }

    setSubmitError(null);
    reset({ description: "" });
    setIsModalOpen(true);
  }

  function handleCloseModal() {
    if (reportMutation.isPending) {
      return;
    }
    setIsModalOpen(false);
    setSubmitError(null);
  }

  async function onSubmit(values: EventReportFormValues) {
    setSubmitError(null);

    try {
      const response = await reportMutation.mutateAsync({
        eventId,
        payload: {
          reason: values.reason,
          description: values.description,
        },
      });

      setReportedEventId(eventId);
      setIsModalOpen(false);
      reset({ description: "" });

      if (response.verifiedBuyer) {
        showToast({
          variant: "success",
          title: "Doğrulanmış Biletli Bildirim Alındı",
          message:
            "Bilet sahibi doğrulamanızla bildiriminiz kaydedildi ve otomatik güvenlik incelemesine dahil edildi.",
        });
      } else {
        showToast({
          variant: "success",
          title: "Bildiriminiz İletildi",
          message:
            "Şikayet kaydınız moderasyon kuyruğuna eklendi. İnceleme ekibimiz en kısa sürede değerlendirecektir.",
        });
      }
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.fieldErrors) {
          for (const [field, message] of Object.entries(error.fieldErrors)) {
            if (isReportField(field)) {
              setError(field, { type: "server", message });
            }
          }
        }

        if (error.status === 409) {
          setSubmitError(
            "Bu karşılaşma için daha önce bildirimde bulundunuz.",
          );
          return;
        }

        if (error.status === 403) {
          if (
            error.errorCode === "ACCOUNT_SUSPENDED" ||
            error.errorCode === "1011"
          ) {
            setSubmitError(mapApiErrorToUserMessage(error));
            return;
          }

          setSubmitError(
            "Bu etkinlik için bildirim gönderme yetkiniz bulunmuyor.",
          );
          return;
        }

        setSubmitError(mapApiErrorToUserMessage(error));
        return;
      }

      setSubmitError("Bildirim gönderilirken beklenmeyen bir hata oluştu.");
    }
  }

  const descriptionDescribedBy = [
    descriptionHintId,
    errors.description ? descriptionErrorId : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-2">
      {hasReportedInSession ? (
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled
            className="w-full"
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="size-3.5 shrink-0 text-status-success"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Bildirim Gönderildi</span>
            </span>
          </Button>
          <p className="text-xs text-ink-secondary">
            Bu karşılaşma için bildiriminiz incelemeye alındı.
          </p>
        </>
      ) : (
        <>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleTriggerClick}
            disabled={isHydrating || isOrganizerOnly}
            className="w-full"
          >
            <span className="inline-flex items-center gap-1.5">
              <Flag
                className="size-3.5 shrink-0 text-ink-secondary"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Etkinliği Bildir</span>
            </span>
          </Button>
          {isOrganizerOnly && (
            <p className="text-xs text-ink-muted">
              Organizatör hesapları etkinlik bildiriminde bulunamaz.
            </p>
          )}
        </>
      )}

      <Modal
        isOpen={isModalOpen && !isOrganizerOnly}
        onClose={handleCloseModal}
        closeOnBackdropClick={!reportMutation.isPending}
        title="Etkinliği Bildir"
        description={`${eventName} — Şüpheli veya hatalı etkinlik bildirimi`}
        className="max-h-[90vh] overflow-y-auto"
      >
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4"
        >
          {submitError && (
            <Alert variant="error" title="Bildirim Gönderilemedi">
              {submitError}
            </Alert>
          )}

          <fieldset
            disabled={reportMutation.isPending}
            className="space-y-2"
            aria-describedby={errors.reason ? reasonErrorId : undefined}
          >
            <legend className="text-sm font-medium text-ink">
              Bildirim Nedeni{" "}
              <span aria-hidden="true" className="text-status-danger">
                *
              </span>
            </legend>

            <div className="space-y-2">
              {REPORT_REASON_OPTIONS.map((option) => {
                const isSelected = selectedReason === option.value;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                      "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60",
                      isSelected
                        ? "border-brand bg-brand/5"
                        : "border-line bg-canvas hover:bg-surface-subtle/60",
                    )}
                  >
                    <input
                      type="radio"
                      value={option.value}
                      className="mt-0.5 size-4 accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      {...register("reason")}
                    />
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block text-sm font-semibold text-ink">
                        {option.label}
                      </span>
                      <span className="block text-xs leading-relaxed text-ink-secondary">
                        {option.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            {errors.reason?.message && (
              <p
                id={reasonErrorId}
                role="alert"
                className="text-xs font-medium text-status-danger"
              >
                {errors.reason.message}
              </p>
            )}
          </fieldset>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={descriptionId}
                className="block text-sm font-medium text-ink"
              >
                Açıklama{" "}
                <span aria-hidden="true" className="text-status-danger">
                  *
                </span>
              </label>
              <span
                className={cn(
                  "tabular-data text-xs",
                  isDescriptionTooLong
                    ? "font-semibold text-status-danger"
                    : "text-ink-muted",
                )}
              >
                {descriptionLength} / {REPORT_DESCRIPTION_MAX_LENGTH}
              </span>
            </div>

            <textarea
              id={descriptionId}
              rows={4}
              disabled={reportMutation.isPending}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={descriptionDescribedBy}
              placeholder="Karşılaşmayla ilgili tespit ettiğiniz sorunu somut detaylarla açıklayın..."
              className={cn(
                "w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted",
                "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1",
                "disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-ink-muted",
                errors.description
                  ? "border-status-danger focus-visible:ring-status-danger"
                  : "border-line-strong focus-visible:border-brand focus-visible:ring-focus",
              )}
              {...register("description")}
            />

            <p id={descriptionHintId} className="text-xs text-ink-muted">
              En az {REPORT_DESCRIPTION_MIN_LENGTH} karakter ile durumu somut
              biçimde özetleyin.
            </p>

            {errors.description?.message && (
              <p
                id={descriptionErrorId}
                role="alert"
                className="text-xs font-medium text-status-danger"
              >
                {errors.description.message}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
            <Button
              variant="secondary"
              size="md"
              onClick={handleCloseModal}
              disabled={reportMutation.isPending}
            >
              Vazgeç
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="md"
              isLoading={reportMutation.isPending}
              loadingText="Gönderiliyor..."
            >
              Bildirimi Gönder
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
