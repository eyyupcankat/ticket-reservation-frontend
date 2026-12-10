import Link from "next/link";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui";

const PLATFORM_PILLARS = [
  {
    badge: { variant: "available" as const, label: "2 Kademeli Harita" },
    title: "50.000 Koltukta 60 FPS Seçim",
    description:
      "Zoom 1 interaktif SVG tribün haritası ve Zoom 2 Canvas blok içi koltuk ızgarası ile deterministik seatCode eşleşmesi.",
  },
  {
    badge: { variant: "locked" as const, label: "10 Dakika Kilit" },
    title: "Yüksek Eşzamanlı Hold Altyapısı",
    description:
      "Redis + Optimistic Locking destekli 10 dakikalık koltuk kilidi ve canlı geri sayım ile adil bilet deneyimi.",
  },
  {
    badge: { variant: "verified" as const, label: "Idempotent Ödeme" },
    title: "Finansal Bütünlük & QR Bilet",
    description:
      "Her ödeme ve iade girişiminde benzersiz UUID v4 Idempotency-Key koruması, anlık PDF bilet ve turnike QR doğrulama.",
  },
];

/**
 * Uygulama ana sayfa kabuğu (Aşama 3'te canlı Süper Lig vitrin & haftanın maçları bağlanacak).
 * Saf Server Component olarak çalışır.
 */
export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <section className="rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-950 via-emerald-900 to-zinc-900 p-8 text-white shadow-sm sm:p-12">
        <div className="max-w-2xl space-y-5">
          <Badge variant="available">Trendyol Süper Lig 2026–2027</Badge>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Stadyum Tribününden Koltuğunu Seç, Saniyeler İçinde Biletini Al
          </h1>

          <p className="text-base leading-relaxed text-emerald-100">
            Yüksek yoğunluklu derbi günleri için tasarlanan interaktif stadyum
            haritası, 10 dakikalık koltuk kilidi ve idempotent ödeme güvencesiyle
            Süper Lig maçlarına güvenle yerini ayırt.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/matches"
              className="inline-flex h-11 items-center justify-center rounded-lg bg-emerald-500 px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Maçları Keşfet
            </Link>
            <Link
              href="/venues"
              className="inline-flex h-11 items-center justify-center rounded-lg border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Stadyumları İncele
            </Link>
          </div>
        </div>
      </section>

      <section aria-label="Platform Özellikleri" className="mt-10 grid gap-6 md:grid-cols-3">
        {PLATFORM_PILLARS.map((pillar) => (
          <Card key={pillar.title}>
            <CardHeader>
              <div>
                <Badge variant={pillar.badge.variant}>
                  {pillar.badge.label}
                </Badge>
              </div>
              <CardTitle className="mt-2">{pillar.title}</CardTitle>
              <CardDescription>{pillar.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Aşama 1 çekirdek altyapısı aktif — canlı maç akışı Aşama 3&apos;te
                bağlanacak.
              </p>
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  );
}
