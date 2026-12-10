"use client";

import { useCallback, useEffect, useId, useSyncExternalStore } from "react";

export interface UseCooldownOptions {
  /**
   * Verilirse bitiş zaman damgası (`expiresAt`) `sessionStorage` içinde saklanır.
   * Sayfa yenilendiğinde (`F5`) kalan saniye korunur; verilmezse yalnızca bellek içinde çalışır.
   */
  storageKey?: string;
}

export interface UseCooldownResult {
  /** Kalan bekleme süresi (tam saniye cinsinden, 0 veya pozitif). */
  remainingSeconds: number;
  /** Geri sayım aktifse (`remainingSeconds > 0`) `true`. */
  isActive: boolean;
  /** Sayacı verilen saniye (varsayılan: `defaultDurationSeconds`) ile başlatır. */
  start: (durationSeconds?: number) => void;
  /** Sayacı anında sıfırlar ve varsa `sessionStorage` kaydını temizler. */
  reset: () => void;
}

interface CooldownEntry {
  expiresAt: number | null;
  listeners: Set<() => void>;
  intervalId: ReturnType<typeof setInterval> | null;
  persistToSession: boolean;
}

const DEFAULT_COOLDOWN_SECONDS = 60;
const cooldownStore = new Map<string, CooldownEntry>();

function notifyEntryListeners(entry: CooldownEntry): void {
  for (const listener of entry.listeners) {
    listener();
  }
}

function readStoredExpiresAt(storageKey: string): number | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) {
      return null;
    }

    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= Date.now()) {
      window.sessionStorage.removeItem(storageKey);
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function writeStoredExpiresAt(storageKey: string, expiresAt: number): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.sessionStorage.setItem(storageKey, String(expiresAt));
  } catch {
    // Özel gizlilik modları veya dolu depolamada sessizce bellek içi moda düşülür
  }
}

function removeStoredExpiresAt(storageKey: string): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // Storage erişim hataları uygulamayı çökertmemelidir
  }
}

function stopEntryInterval(entry: CooldownEntry): void {
  if (entry.intervalId !== null) {
    clearInterval(entry.intervalId);
    entry.intervalId = null;
  }
}

function getOrCreateEntry(
  key: string,
  persistToSession: boolean,
): CooldownEntry {
  const existing = cooldownStore.get(key);
  if (existing) {
    if (persistToSession && !existing.persistToSession) {
      existing.persistToSession = true;
    }
    return existing;
  }

  const created: CooldownEntry = {
    expiresAt: persistToSession ? readStoredExpiresAt(key) : null,
    listeners: new Set(),
    intervalId: null,
    persistToSession,
  };
  cooldownStore.set(key, created);
  return created;
}

function calculateRemainingSeconds(
  key: string,
  entry: CooldownEntry,
): number {
  if (entry.expiresAt === null && entry.persistToSession) {
    entry.expiresAt = readStoredExpiresAt(key);
  }

  if (entry.expiresAt === null) {
    return 0;
  }

  const diffMs = entry.expiresAt - Date.now();
  if (diffMs <= 0) {
    entry.expiresAt = null;
    if (entry.persistToSession) {
      removeStoredExpiresAt(key);
    }
    stopEntryInterval(entry);
    return 0;
  }

  return Math.ceil(diffMs / 1000);
}

function ensureEntryInterval(key: string, entry: CooldownEntry): void {
  if (entry.intervalId !== null || entry.listeners.size === 0) {
    return;
  }

  if (calculateRemainingSeconds(key, entry) <= 0) {
    return;
  }

  entry.intervalId = setInterval(() => {
    const remaining = calculateRemainingSeconds(key, entry);
    if (remaining <= 0) {
      stopEntryInterval(entry);
    }
    notifyEntryListeners(entry);
  }, 1000);
}

/**
 * Belirtilen `storageKey` altındaki kalıcı geri sayım kaydını ve aktif bellek içi
 * zamanlayıcıyı temizler (ör. şifre sıfırlama/değiştirme tamamlandığında).
 */
export function clearCooldownStorage(storageKey: string): void {
  removeStoredExpiresAt(storageKey);

  const entry = cooldownStore.get(storageKey);
  if (!entry) {
    return;
  }

  entry.expiresAt = null;
  stopEntryInterval(entry);
  notifyEntryListeners(entry);
}

/**
 * 2FA OTP yeniden gönderimi gibi hız sınırlı işlemler için SSR/hydration güvenli
 * geri sayım (cooldown) hook'u.
 *
 * Mimari ve Güvenlik Notları:
 * - **Next.js 16 `cacheComponents` & Hydration Güvenliği:** `useSyncExternalStore` içinde
 *   `getServerSnapshot` her zaman `0` döner; böylece sunucu ön-render'ında `Date.now()`
 *   veya `sessionStorage` okunmaz, hydration mismatch oluşmaz.
 * - **ESLint `react-hooks/set-state-in-effect` Uyumu:** Sayaç durumu harici bir store
 *   üzerinden abonelikle yönetilir; `useEffect` içinde senkron `setState` çağrılmaz.
 * - **Timer Sızıntı Koruması:** Son abone ayrıldığında `clearInterval` anında çalışır;
 *   `storageKey` verilmişse kalan bitiş zaman damgası (`expiresAt`) `sessionStorage`'da
 *   korunduğundan `F5` sonrası sayaç kaldığı saniyeden devam eder.
 *
 * @param defaultDurationSeconds `start()` parametresiz çağrıldığında kullanılacak süre (varsayılan: 60 sn)
 * @param options Kalıcılık ayarları (`storageKey`)
 */
export function useCooldown(
  defaultDurationSeconds: number = DEFAULT_COOLDOWN_SECONDS,
  options?: UseCooldownOptions,
): UseCooldownResult {
  const generatedId = useId();
  const storageKey = options?.storageKey;
  const persistToSession = Boolean(storageKey);
  const effectiveKey = storageKey ?? `memory-cooldown:${generatedId}`;

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const entry = getOrCreateEntry(effectiveKey, persistToSession);
      entry.listeners.add(onStoreChange);
      ensureEntryInterval(effectiveKey, entry);

      return () => {
        entry.listeners.delete(onStoreChange);
        if (entry.listeners.size === 0) {
          stopEntryInterval(entry);
          if (!entry.persistToSession) {
            cooldownStore.delete(effectiveKey);
          }
        }
      };
    },
    [effectiveKey, persistToSession],
  );

  const getSnapshot = useCallback(() => {
    const entry = getOrCreateEntry(effectiveKey, persistToSession);
    return calculateRemainingSeconds(effectiveKey, entry);
  }, [effectiveKey, persistToSession]);

  const getServerSnapshot = useCallback(() => 0, []);

  const remainingSeconds = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  // Eğer start() çağrısı henüz mount/subscribe döngüsü tamamlanmadan önce gerçekleşirse
  // interval'ın aktifleşmesini garanti eder
  useEffect(() => {
    if (remainingSeconds > 0) {
      const entry = getOrCreateEntry(effectiveKey, persistToSession);
      ensureEntryInterval(effectiveKey, entry);
    }
  }, [effectiveKey, persistToSession, remainingSeconds]);

  const start = useCallback(
    (durationSeconds: number = defaultDurationSeconds) => {
      const normalizedSeconds = Math.max(0, Math.floor(durationSeconds));
      const entry = getOrCreateEntry(effectiveKey, persistToSession);

      if (normalizedSeconds === 0) {
        entry.expiresAt = null;
        if (persistToSession) {
          removeStoredExpiresAt(effectiveKey);
        }
        stopEntryInterval(entry);
        notifyEntryListeners(entry);
        return;
      }

      const expiresAt = Date.now() + normalizedSeconds * 1000;
      entry.expiresAt = expiresAt;
      if (persistToSession) {
        writeStoredExpiresAt(effectiveKey, expiresAt);
      }

      stopEntryInterval(entry);
      ensureEntryInterval(effectiveKey, entry);
      notifyEntryListeners(entry);
    },
    [defaultDurationSeconds, effectiveKey, persistToSession],
  );

  const reset = useCallback(() => {
    const entry = getOrCreateEntry(effectiveKey, persistToSession);
    entry.expiresAt = null;
    if (persistToSession) {
      removeStoredExpiresAt(effectiveKey);
    }
    stopEntryInterval(entry);
    notifyEntryListeners(entry);
  }, [effectiveKey, persistToSession]);

  return {
    remainingSeconds,
    isActive: remainingSeconds > 0,
    start,
    reset,
  };
}
