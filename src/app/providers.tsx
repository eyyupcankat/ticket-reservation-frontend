"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AuthProvider } from "@/features/auth";
import { ToastProvider } from "@/shared/components/ui";
import { createAppQueryClient } from "@/shared/lib/queryClient";

/**
 * Uygulama kökü global sağlayıcı bileşeni (`src/app/layout.tsx` tarafından sarılır).
 *
 * Neden `'use client'` ve `useState(() => createAppQueryClient())`?
 * - React Context sağlayıcıları (`QueryClientProvider`, `ToastProvider`) yalnızca Client Component
 *   sınırında çalışır.
 * - `QueryClient` modül seviyesinde tekil (global) değişken yerine `useState` lazy initializer ile
 *   oluşturulur; böylece SSR sırasında farklı kullanıcıların önbellekleri asla birbirine karışmaz.
 */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => createAppQueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
