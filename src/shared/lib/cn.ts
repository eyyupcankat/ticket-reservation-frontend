/**
 * Koşullu CSS sınıf adlarını (Tailwind CSS) güvenli biçimde birleştiren saf yardımcı fonksiyon.
 *
 * Neden var?
 * - Bileşen varyantları ve dışarıdan gelen opsiyonel `className` prop'larını
 *   `undefined`, `null` veya `false` değerlerini temizleyerek tek bir string'e dönüştürür.
 * - Ekstra üçüncü parti bağımlılık gerektirmeden tüm atomik UI bileşenlerinde kullanılır.
 *
 * @param classes Birleştirilecek sınıf adları veya koşullu ifadeler
 * @returns Boşlukla ayrılmış temiz sınıf adı metni
 */
export function cn(
  ...classes: ReadonlyArray<string | false | null | undefined>
): string {
  return classes.filter(Boolean).join(" ");
}
