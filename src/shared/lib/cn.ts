import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Koşullu CSS sınıf adlarını birleştiren ve çakışan Tailwind CSS utility sınıflarını
 * deterministik olarak çözümleyen yardımcı fonksiyon.
 *
 * Neden hem `clsx` hem `tailwind-merge`?
 * - `clsx`: String, boolean, `undefined`, `null`, nesne (`{ "bg-brand": isActive }`) ve
 *   iç içe dizi söz dizimlerini tek bir sınıf metnine indirger.
 * - `tailwind-merge`: Aynı CSS özelliğini hedefleyen Tailwind sınıflarında (ör. `px-4` + `px-2`,
 *   `text-sm` + `text-lg`, `bg-brand` + `bg-surface`) dışarıdan gelen son sınıfın güvenle
 *   kazanmasını sağlar; böylece bileşen `className` override'ları CSS bildirim sırasına bağımlı kalmaz.
 *
 * @param inputs Birleştirilecek sınıf adları, koşullu nesneler veya diziler
 * @returns Çakışmaları temizlenmiş, boşlukla ayrılmış Tailwind sınıf adı metni
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
