"use client";

import { useEffect, useState } from "react";

/**
 * Hızlı değişen kullanıcı girdilerini (ör. takım/maç arama kutusu) belirli bir
 * bekleme süresi (`delayMs`) boyunca geciktirerek yalnızca son kararlı değeri
 * yansıtan performans ve ağ trafiği koruma hook'u.
 *
 * Spring Boot / Backend Analojisi:
 * - Backend tarafındaki Rate Limiting veya arama sorgularını önbelleğe alma
 *   yaklaşımının istemci tarafındaki tamamlayıcısıdır. Kullanıcı `"Galatasaray"`
 *   yazarken her tuş vuruşunda `GET /api/v1/events` isteği atılması yerine,
 *   yazmayı bıraktıktan `delayMs` milisaniye sonra tek bir istek tetiklenir.
 *
 * Mimari & ESLint Güvenlik Notları:
 * - `delayMs <= 0` verildiğinde `useEffect` içinde senkron `setState` çağırmaktan
 *   (`react-hooks/set-state-in-effect`) kaçınmak için doğrudan render aşamasında
 *   güncel `value` döndürülür ve efekt erken sonlandırılır.
 * - Bileşen unmount edildiğinde veya `value`/`delayMs` değiştiğinde önceki
 *   `setTimeout` zamanlayıcısı `clearTimeout` ile temizlenir (bellek/timer sızıntısı önlenir).
 *
 * @param value Geciktirilecek ham değer
 * @param delayMs Bekleme süresi (milisaniye, varsayılan: `300`)
 * @returns Bekleme süresi sonunda kararlı hale gelmiş son değer
 */
export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    if (delayMs <= 0) {
      return;
    }

    const timerId = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      clearTimeout(timerId);
    };
  }, [value, delayMs]);

  return delayMs <= 0 ? value : debouncedValue;
}
