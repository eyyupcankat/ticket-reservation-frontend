"use client";

import { Mail, ShieldCheck, User } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui";
import type { Role } from "@/shared/types";
import { useAuth } from "../hooks/useAuth";
import { ChangePasswordCard } from "./ChangePasswordCard";
import { SecuritySessionsCard } from "./SecuritySessionsCard";

const ROLE_LABELS: Record<Role, string> = {
  USER: "Taraftar",
  ORGANIZER: "Kulüp Organizatörü",
  ADMIN: "Yönetici",
};

/**
 * `/profile` sayfasının istemci tarafı profil özeti ve oturum güvenliği görünümü.
 *
 * Mimari Not:
 * - Sayfa düzeyinde `<RoleGuard>` tarafından korunur; `user` eksikse hiçbir varsayılan
 *   rol/veri üretmeden `null` döner (fail-secure).
 * - Kullanıcı verisi yalnızca TanStack Query (`useAuth`) kaynağından okunur.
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
          Hesap bilgilerinizi inceleyin ve aktif cihaz oturumlarınızı güvenle
          yönetin.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-ink">
                <User
                  className="size-4"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </div>
              <div>
                <CardTitle>Hesap Özeti</CardTitle>
                <CardDescription>
                  Sunucu tarafından doğrulanmış temel kimlik bilgileriniz
                </CardDescription>
              </div>
            </div>

            <Badge variant={user.role === "ADMIN" ? "brand" : "info"}>
              {ROLE_LABELS[user.role]}
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-line bg-canvas p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-ink-secondary">
                <User className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Ad Soyad</span>
              </dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {user.name}
              </dd>
            </div>

            <div className="rounded-lg border border-line bg-canvas p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-ink-secondary">
                <Mail className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>E-posta Adresi</span>
              </dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {user.email}
              </dd>
            </div>

            <div className="rounded-lg border border-line bg-canvas p-3.5 sm:col-span-2">
              <dt className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-ink-secondary">
                <ShieldCheck
                  className="size-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Hesap Rolü</span>
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">
                {ROLE_LABELS[user.role]} ({user.role})
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <ChangePasswordCard />

      <SecuritySessionsCard />
    </section>
  );
}
