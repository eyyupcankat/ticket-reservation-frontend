import { Building2, ShieldCheck } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui";
import type { SubMerchantType, UserResponseDto } from "@/shared/types";

export interface OrganizerKycSummaryCardProps {
  /** Sunucudan doğrulanmış aktif kullanıcı profili */
  user: UserResponseDto;
}

const SUB_MERCHANT_TYPE_LABELS: Record<SubMerchantType, string> = {
  PERSONAL: "Şahıs",
  PRIVATE_COMPANY: "Şahıs Şirketi",
  LIMITED_OR_JOINT_STOCK_COMPANY: "Sermaye Şirketi (Ltd. / A.Ş.)",
};

/**
 * Kulüp Organizatörü hesapları için salt-okunur maskeli KYC & KVKK özet kartı.
 *
 * Güvenlik ve KVKK İlkeleri:
 * - Yalnızca `ORGANIZER` rolündeki veya maskeli KYC verisi taşıyan hesaplarda görünür;
 *   standart taraftar (`USER`) hesaplarında `null` döner.
 * - Backend (`POST /api/v1/users/sub-merchant`) veritabanında yalnızca maskeli TCKN/VKN
 *   (`identityMasked`) ve maskeli IBAN (`ibanMasked`) sakladığı için arayüzde yalnızca
 *   bu maskeli özetler `tabular-data` hizalamasıyla salt-okunur gösterilir.
 */
export function OrganizerKycSummaryCard({ user }: OrganizerKycSummaryCardProps) {
  const hasKycData = Boolean(
    user.subMerchantType || user.identityMasked || user.ibanMasked,
  );

  if (user.role !== "ORGANIZER" && !hasKycData) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-ink">
              <Building2
                className="size-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </div>
            <div>
              <CardTitle>Kulüp KYC &amp; KVKK Özeti</CardTitle>
              <CardDescription>
                Alt üye işyeri finansal doğrulama kayıtlarınızın KVKK uyumlu
                maskeli özeti
              </CardDescription>
            </div>
          </div>

          {!hasKycData ? (
            <Badge variant="warning">KYC Bekleniyor</Badge>
          ) : user.isPayoutFrozen ? (
            <Badge variant="warning">Hakediş Donduruldu</Badge>
          ) : (
            <Badge variant="verified">KYC Tamamlandı</Badge>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {!hasKycData ? (
          <div className="rounded-lg border border-line bg-canvas p-4 text-sm text-ink-secondary">
            <p className="font-semibold text-ink">
              Alt Üye İşyeri Doğrulaması Henüz Tamamlanmadı
            </p>
            <p className="mt-1 leading-relaxed">
              Bilet satışlarından hakediş alabilmek için kulüp veya şirket KYC
              bilgilerinizi tanımlamanız gerekir. Doğrulama tamamlandığında
              TCKN/VKN ve IBAN bilgileriniz burada yalnızca maskelenmiş özet
              olarak salt-okunur görüntülenecektir.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <dl className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-line bg-canvas p-3.5">
                <dt className="text-xs font-medium tracking-wide text-ink-secondary">
                  Alt Üye İşyeri Türü
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">
                  {user.subMerchantType
                    ? SUB_MERCHANT_TYPE_LABELS[user.subMerchantType]
                    : "Belirtilmedi"}
                </dd>
              </div>

              <div className="rounded-lg border border-line bg-canvas p-3.5">
                <dt className="text-xs font-medium tracking-wide text-ink-secondary">
                  Maskeli Kimlik / VKN
                </dt>
                <dd className="tabular-data mt-1 text-sm font-semibold text-ink">
                  {user.identityMasked ?? "—"}
                </dd>
              </div>

              <div className="rounded-lg border border-line bg-canvas p-3.5">
                <dt className="text-xs font-medium tracking-wide text-ink-secondary">
                  Maskeli IBAN
                </dt>
                <dd className="tabular-data mt-1 text-sm font-semibold text-ink">
                  {user.ibanMasked ?? "—"}
                </dd>
              </div>
            </dl>

            <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-subtle/60 px-3.5 py-2.5 text-xs text-ink-secondary">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-ink"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>
                KVKK ve ödeme güvenliği gereği ham TCKN/VKN ve tam IBAN
                numaraları istemci tarafında saklanmaz; yalnızca sunucu
                tarafından maskelenmiş salt-okunur özet gösterilir.
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
