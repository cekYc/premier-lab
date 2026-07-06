// Sezon yardımcıları — maçlar sezon bazında filtrelenip analiz edilir.
import { Match } from "./types";

// "e9a3" → 903 gibi sıralanabilir anahtar; tanınmayan format en sona
export function seasonSortKey(s: string): number {
  const m = /e(\d+)a(\d+)/i.exec(s);
  return m ? Number(m[1]) * 100 + Number(m[2]) : -1;
}

// Veri setindeki sezonlar, yeniden eskiye
export function listSeasons(matches: Match[]): string[] {
  const set = new Set(
    matches.map((m) => m.season).filter((s): s is string => Boolean(s))
  );
  return [...set].sort(
    (a, b) => seasonSortKey(b) - seasonSortKey(a) || b.localeCompare(a)
  );
}

export function filterBySeason(matches: Match[], season?: string): Match[] {
  if (!season) return matches;
  return matches.filter((m) => m.season === season);
}

// "e9a3" → "E9 A3"
export function seasonLabel(s: string): string {
  const m = /e(\d+)a(\d+)/i.exec(s);
  return m ? `E${m[1]} A${m[2]}` : s;
}
