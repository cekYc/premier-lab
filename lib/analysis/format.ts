// Sayıların Türkçe yazımı: %44, 0,18, maç başına 1,2 round.
export const DASH = "–";

export const pct = (v: number | null): string => (v === null ? DASH : `%${Math.round(v * 100)}`);

export const num = (v: number | null, digits = 0): string =>
  v === null
    ? DASH
    : v.toLocaleString("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Zaten 0-100 olan yüzdeler (KAST, HS). */
export const points = (v: number | null): string => (v === null ? DASH : `%${Math.round(v)}`);

export const signed = (v: number): string => (v > 0 ? `+${num(v)}` : v < 0 ? `−${num(-v)}` : "0");
