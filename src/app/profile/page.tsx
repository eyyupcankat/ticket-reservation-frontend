import type { Metadata } from "next";
import { ProfileView, RoleGuard } from "@/features/auth";

export const metadata: Metadata = {
  title: "Profil ve Güvenlik | Süper Lig Bilet",
  description:
    "Hesap bilgilerinizi görüntüleyin ve aktif cihaz oturumlarınızı güvenle yönetin.",
};

/**
 * `/profile` kullanıcı profili ve oturum güvenliği sayfası.
 *
 * Mimari Not:
 * - Sayfa dosyası Server Component olarak kalır ve sayfa metadata'sını dışa aktarır.
 * - Erişim kontrolü UX katmanında `<RoleGuard>` (oturum açmış tüm roller) ile sağlanır;
 *   gerçek yetkilendirme Spring Boot backend tarafından uygulanır.
 */
export default function ProfilePage() {
  return (
    <RoleGuard>
      <ProfileView />
    </RoleGuard>
  );
}
