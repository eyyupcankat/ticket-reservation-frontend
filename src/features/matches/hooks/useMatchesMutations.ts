"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ApiClientError } from "@/shared/api";
import { matchesApi } from "../api/matchesApi";
import type {
  CreateEventReportRequestDto,
  EventReportResponseDto,
} from "../types/matchTypes";
import { matchesQueryKeys } from "./useMatchesQueries";

export interface CreateEventReportVariables {
  /** Şikayet edilecek karşılaşmanın UUID'si */
  eventId: string;
  /** `reason` ve `description` taşıyan doğrulanmış bildirim gövdesi */
  payload: CreateEventReportRequestDto;
}

/**
 * Topluluk şikayeti / fraud bildirimi (`POST /api/v1/events/{id}/reports`) mutasyon kancası.
 *
 * Mimari ve Cache Invalidation Akışı:
 * - Başarılı `201 Created` yanıtı sonrası `["events", "detail", eventId]` ve tüm
 *   `["events"]` liste sorguları invalidate edilir.
 * - Neden kritik? Backend'de 5. doğrulanmış biletli şikayet (`verifiedBuyer: true`)
 *   geldiğinde Spring AOP proxy üzerinden `@CacheEvict` ile Redis maç önbelleğini
 *   temizler ve karşılaşmayı otomatik `SUSPENDED` durumuna çeker. İstemci önbelleğinin
 *   de anında yenilenmesi sayesinde sayfadaki kırmızı `SUSPENDED` uyarı bandı ve koltuk
 *   kilidi kullanıcı ekranında hemen devreye girer.
 */
export function useCreateEventReportMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    EventReportResponseDto,
    ApiClientError,
    CreateEventReportVariables
  >({
    mutationFn: ({ eventId, payload }) =>
      matchesApi.createEventReport(eventId, payload),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: matchesQueryKeys.detail(variables.eventId),
      });
      void queryClient.invalidateQueries({
        queryKey: matchesQueryKeys.all,
      });
    },
  });
}
