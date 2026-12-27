// Sezon kodları: HenrikDev "e10a3" döndürür, Riot 2025'ten beri "V25: A3" yazar.
import type { Match } from "./types";

const parse = (s: string): { episode: number; act: number } | null => {
  const e = /^e(\d+)a(\d+)$/i.exec(s.trim());
  if (e) return { episode: Number(e[1]), act: Number(e[2]) };
  const v = /^v(\d{2})\D*a(?:ct)?\s*(\d+)$/i.exec(s.trim());
  // V25, 9. bölümün devamıdır: V25 = e10, V26 = e11
  return v ? { episode: Number(v[1]) - 15, act: Number(v[2]) } : null;
};

const sortKey = (s: string): number => {
  const p = parse(s);
  return p ? p.episode * 100 + p.act : -1;
};

/** Maçlarda geçen sezonlar, yeniden eskiye. */
export function listSeasons(matches: readonly Match[]): string[] {
  const seasons = new Set(matches.flatMap((m) => (m.season ? [m.season] : [])));
  return [...seasons].sort((a, b) => sortKey(b) - sortKey(a) || b.localeCompare(a));
}

export const filterBySeason = (matches: Match[], season?: string): Match[] =>
  season ? matches.filter((m) => m.season === season) : matches;

/** Elle maç girerken seçilebilsin diye, kayıtlı son sezonun bir sonrası. */
export function nextSeason(latest: string): string | null {
  const p = parse(latest);
  if (!p) return null;
  // 2025'ten beri bir yılda 6, öncesinde bölüm başına 3 act vardır
  const acts = p.episode >= 10 ? 6 : 3;
  return p.act < acts ? `e${p.episode}a${p.act + 1}` : `e${p.episode + 1}a1`;
}

export function seasonLabel(s: string): string {
  const p = parse(s);
  if (!p) return s;
  return p.episode >= 10 ? `V${p.episode + 15} Act ${p.act}` : `E${p.episode} Act ${p.act}`;
}
