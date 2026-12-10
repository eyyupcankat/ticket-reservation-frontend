"use client";

import { LogOut, ShieldAlert, Smartphone } from "lucide-react";
import { useState } from "react";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Modal,
} from "@/shared/components/ui";
import { useLogout, useLogoutAll } from "../hooks/useAuthMutations";

/**
 * Tek cihazdan ve tüm aktif cihazlardan çıkış (`logout` / `logout-all`) işlemlerini yöneten güvenlik kartı.
 *
 * Mimari ve Güvenlik Akışı:
 * - **Tek Cihaz Çıkış (`useLogout`):** Aktif `refreshToken` gövdesiyle `POST /api/v1/auth/logout`
 *   çağırır; backend/ağ hatası durumunda dahi `finally` bloğunda yerel token'ları ve önbelleği
 *   fail-secure temizler.
 * - **Tüm Cihazlardan Çıkış (`useLogoutAll`):** Onay `Modal`'ı ile kullanıcıdan açık onay alır
 *   ve `POST /api/v1/auth/logout-all` uç noktasını tetikler. `5xx` veya ağ hatası durumunda
 *   yerel oturumu silmez; modal içinde açık Türkçe hata göstererek kullanıcının diğer
 *   cihazların hâlâ aktif olduğunu bilmesini ve yeniden denemesini sağlar.
 */
export function SecuritySessionsCard() {
  const logoutMutation = useLogout();
  const logoutAllMutation = useLogoutAll();

  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [logoutAllError, setLogoutAllError] = useState<string | null>(null);

  const isAnyMutationPending =
    logoutMutation.isPending || logoutAllMutation.isPending;

  function handleOpenConfirmModal() {
    setLogoutAllError(null);
    setIsConfirmOpen(true);
  }

  function handleCloseConfirmModal() {
    if (logoutAllMutation.isPending) {
      return;
    }
    setLogoutAllError(null);
    setIsConfirmOpen(false);
  }

  async function handleConfirmLogoutAll() {
    setLogoutAllError(null);

    try {
      await logoutAllMutation.mutateAsync();
      setIsConfirmOpen(false);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        setLogoutAllError(mapApiErrorToUserMessage(error));
        return;
      }

      setLogoutAllError(
        "Tüm cihazlardan çıkış yapılırken beklenmeyen bir hata oluştu. Diğer cihazlarınızdaki oturumlar hâlâ açık olabilir.",
      );
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-ink">
              <Smartphone
                className="size-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </div>
            <div>
              <CardTitle>Oturum Güvenliği</CardTitle>
              <CardDescription>
                Bu tarayıcıdaki oturumunuzu sonlandırın veya hesabınızın açık
                olduğu tüm cihazlardaki yetkileri tek seferde iptal edin.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-col justify-between gap-4 rounded-lg border border-line bg-canvas p-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-ink">
                Bu Cihazdan Çıkış Yap
              </p>
              <p className="text-sm text-ink-secondary">
                Yalnızca şu anda kullandığınız tarayıcı oturumu kapatılır; diğer
                cihazlarınızdaki açık oturumlar korunur.
              </p>
            </div>

            <Button
              variant="secondary"
              onClick={() => logoutMutation.mutate()}
              isLoading={logoutMutation.isPending}
              loadingText="Çıkış yapılıyor..."
              disabled={logoutAllMutation.isPending}
              className="shrink-0"
            >
              <LogOut
                className="mr-1.5 inline-block size-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Bu Cihazdan Çıkış Yap
            </Button>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-lg border border-status-danger-border bg-status-danger-soft/40 p-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-ink">
                Tüm Cihazlardan Çıkış Yap
              </p>
              <p className="text-sm text-ink-secondary">
                Hesabınıza giriş yapılmış tüm telefon, tablet ve masaüstü
                tarayıcılardaki yenileme anahtarlarını anında geçersiz kılar.
              </p>
            </div>

            <Button
              variant="danger"
              onClick={handleOpenConfirmModal}
              disabled={isAnyMutationPending}
              className="shrink-0"
            >
              <ShieldAlert
                className="mr-1.5 inline-block size-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Tüm Cihazlardan Çıkış Yap
            </Button>
          </div>
        </CardContent>
      </Card>

      <Modal
        isOpen={isConfirmOpen}
        onClose={handleCloseConfirmModal}
        closeOnBackdropClick={!logoutAllMutation.isPending}
        title="Tüm Cihazlardan Çıkış Yap"
        description="Bu işlem mevcut cihazınız dahil tüm açık oturumlarınızı anında sonlandırır."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={handleCloseConfirmModal}
              disabled={logoutAllMutation.isPending}
            >
              Vazgeç
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmLogoutAll}
              isLoading={logoutAllMutation.isPending}
              loadingText="Oturumlar sonlandırılıyor..."
            >
              Tüm Oturumları Sonlandır
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-ink-secondary">
            Onayladığınızda başka telefon, tablet veya tarayıcılarda açık olan
            tüm oturumlarınız ve yenileme anahtarlarınız iptal edilir. Devam
            etmek için tekrar giriş yapmanız gerekecektir.
          </p>

          {logoutAllError && (
            <Alert variant="error" title="Tüm Cihazlardan Çıkış Yapılamadı">
              {logoutAllError}
            </Alert>
          )}
        </div>
      </Modal>
    </>
  );
}
