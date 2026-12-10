"use client";

import { Alert } from "@/shared/components/ui";
import { useAuth } from "../hooks/useAuth";
import { ChangePasswordCard } from "./ChangePasswordCard";
import { OrganizerKycSummaryCard } from "./OrganizerKycSummaryCard";
import { ProfileDetailsCard } from "./ProfileDetailsCard";
import { SecuritySessionsCard } from "./SecuritySessionsCard";

/**
 * `/profile` sayfasının istemci tarafı profil yönetimi, KYC özeti ve oturum güvenliği görünümü.
 *
 * Mimari Not:
 * - Sayfa düzeyinde `<RoleGuard>` tarafından korunur; `user` eksikse hiçbir varsayılan
 *   rol/veri üretmeden `null` döner (fail-secure).
 * - Kullanıcı verisi yalnızca TanStack Query (`useAuth`) kaynağından okunur.
 * - `isSuspended` veya `isPayoutFrozen` bayrakları açık olduğunda sayfanın en üstünde
 *   kapatılamayan (`Alert`) güvenlik/hakediş uyarı bantları gösterilir.
 */
export function ProfileView() {
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <section className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Profil ve Hesap Güvenliği
        </h1>
        <p className="text-sm text-ink-secondary">
          Hesap bilgilerinizi güncelleyin, doğrulama durumunuzu kontrol edin ve
          aktif cihaz oturumlarınızı güvenle yönetin.
        </p>
      </div>

      {user.isSuspended && (
        <Alert variant="error" title="Hesabınız Askıya Alındı">
          Hesabınız güvenlik veya yönetici incelemesi nedeniyle geçici olarak
          askıya alınmıştır. Bu durumda profil bilgileriniz değiştirilemez;
          destek ekibiyle iletişime geçebilir veya aktif oturumlarınızı
          sonlandırabilirsiniz.
        </Alert>
      )}

      {user.isPayoutFrozen && (
        <Alert variant="warning" title="Hakediş Ödemeleriniz Donduruldu">
          Organizatör hesabınıza ait hakediş ödemeleri güvenlik incelemesi
          nedeniyle geçici olarak dondurulmuştur. Yeni etkinlik oluşturma ve
          ödeme aktarımları inceleme tamamlanana kadar kısıtlıdır.
        </Alert>
      )}

      <ProfileDetailsCard key={user.id} user={user} />

      <OrganizerKycSummaryCard user={user} />

      <ChangePasswordCard />

      <SecuritySessionsCard />
    </section>
  );
}
