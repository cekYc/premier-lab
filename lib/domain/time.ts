// Tarih yardımcıları. Uygulama kullanıcının kendi bilgisayarında çalıştığı için
// "gün", sunucunun yerel saat dilimine göre belirlenir.

const pad = (n: number) => String(n).padStart(2, "0");

/** Maçın oynandığı yerel gün: "2026-12-27". */
export function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Yalnızca günü bilinen maçlar için zaman damgası. 12:00Z, UTC-12 ile UTC+11
 * arasındaki her yerde aynı takvim gününe düşer; 00:00Z ise batıda bir gün geri kayar.
 */
export function dayToIso(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T12:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || !d.toISOString().startsWith(day)) return null;
  return d.toISOString();
}

/** Bilinmeyen biçimdeki bir tarihi ISO'ya çevirir; çevrilemiyorsa null. */
export function toIso(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  // Unix saniyesi ile milisaniyesini ayırt et
  const d = new Date(typeof value === "number" && value < 1e11 ? value * 1000 : value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });

export const formatShortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });

/** "12:34" veya "1:02:03" → saniye. Geçersizse null. */
export function parseClock(text: string): number | null {
  const parts = text.trim().split(":");
  if (parts.length < 1 || parts.length > 3 || parts.some((p) => !/^\d{1,5}$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n > 59)) return null;
  return nums.reduce((acc, n) => acc * 60 + n, 0);
}

export function formatClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
