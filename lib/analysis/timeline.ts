// Kill zaman çizelgesinden oyuncu istatistikleri.
//
// Kaynak yalnızca "kim, kimi, ne zaman" bilgisini verir. İlk kill, takas, KAST,
// çoklu kill ve clutch buradan türetilir. İndirilen maçlar da demo verisi de bu
// tek modülü kullanır.

import { CLUTCH_ODDS } from "./benchmarks";

/** Bir ölümün "takas edildi" sayılması için katilin ölmesi gereken süre. */
export const TRADE_WINDOW_MS = 5_000;

export interface TimelinePlayer {
  id: string;
  team: string;
}

export interface Kill {
  /** Round içindeki an; bilinmiyorsa Infinity. */
  timeMs: number;
  /** Spike, düşme gibi katilsiz ölümlerde null. */
  killer: string | null;
  victim: string;
  /** Spike patlamasıyla ölüm: istatistikte ölüm sayılmaz. */
  spike?: boolean;
  assistants: readonly string[];
}

export interface TimelineRound {
  winner: string;
  kills: readonly Kill[];
  /** Round'un bittiği an (spike çözüldü/patladı). Sonraki ölümler clutch bozmaz. */
  endMs?: number;
}

export interface DerivedStats {
  firstKills: number;
  firstDeaths: number;
  tradedDeaths: number;
  tradeKills: number;
  kastRounds: number;
  clutchAttempts: number;
  clutchWins: number;
  /** Girilen 1vX'lerden ortalama bir oyuncunun kazanacağı sayı. */
  clutchExpected: number;
  multikills: { k3: number; k4: number; k5: number };
}

const zero = (): DerivedStats => ({
  firstKills: 0,
  firstDeaths: 0,
  tradedDeaths: 0,
  tradeKills: 0,
  kastRounds: 0,
  clutchAttempts: 0,
  clutchWins: 0,
  clutchExpected: 0,
  multikills: { k3: 0, k4: 0, k5: 0 },
});

const byTime = (a: Kill, b: Kill) => (a.timeMs === b.timeMs ? 0 : a.timeMs - b.timeMs);

/** Rakibe karşı atılmış kill mi? Takım arkadaşı ve kendi kendine ölüm sayılmaz. */
const isEnemyKill = (k: Kill, teamOf: ReadonlyMap<string, string>): boolean => {
  const killer = k.killer === null ? undefined : teamOf.get(k.killer);
  const victim = teamOf.get(k.victim);
  return killer !== undefined && victim !== undefined && killer !== victim;
};

/** Round'un açılış düellosu: rakibe karşı atılan ilk kill. */
export function openingKill(
  kills: readonly Kill[],
  teamOf: ReadonlyMap<string, string>
): (Kill & { killer: string }) | null {
  const first = [...kills]
    .sort(byTime)
    .find((k) => Number.isFinite(k.timeMs) && isEnemyKill(k, teamOf));
  return (first as Kill & { killer: string }) ?? null;
}

export function deriveStats(
  players: readonly TimelinePlayer[],
  rounds: readonly TimelineRound[]
): Map<string, DerivedStats> {
  const stats = new Map(players.map((p) => [p.id, zero()]));
  const teamOf = new Map(players.map((p) => [p.id, p.team]));

  for (const round of rounds) {
    const kills = [...round.kills].sort(byTime);
    const enemyKills = kills.filter((k) => isEnemyKill(k, teamOf));

    const opening = openingKill(kills, teamOf);
    if (opening) {
      stats.get(opening.killer)!.firstKills += 1;
      stats.get(opening.victim)!.firstDeaths += 1;
    }

    // Takas: ölen oyuncunun katili, kısa süre içinde onun takımınca öldürüldü.
    const traded = new Set<string>();
    const tradingKills = new Set<Kill>();
    for (const death of enemyKills) {
      const answer = enemyKills.find(
        (k) =>
          k.victim === death.killer &&
          k.killer !== death.victim && // öldükten sonra gelen kendi kill'i takas değildir
          k.timeMs >= death.timeMs &&
          k.timeMs - death.timeMs <= TRADE_WINDOW_MS
      );
      if (!answer) continue;
      stats.get(death.victim)!.tradedDeaths += 1;
      traded.add(death.victim);
      tradingKills.add(answer); // aynı kill iki ölümün intikamı olsa da bir kez sayılır
    }
    for (const k of tradingKills) stats.get(k.killer!)!.tradeKills += 1;

    // KAST: kill, asist, hayatta kalma ya da takas. Hiç kill olmayan round'da
    // herkes hayatta kalmıştır; o round da sayılır. Spike'la ölmek round bittikten
    // sonradır, hayatta kalmayı bozmaz.
    const died = new Set(kills.filter((k) => !k.spike).map((k) => k.victim));
    const assisted = new Set(enemyKills.flatMap((k) => k.assistants));
    const killCount = new Map<string, number>();
    for (const k of enemyKills) killCount.set(k.killer!, (killCount.get(k.killer!) ?? 0) + 1);
    for (const [id, s] of stats) {
      const n = killCount.get(id) ?? 0;
      if (n > 0 || assisted.has(id) || !died.has(id) || traded.has(id)) s.kastRounds += 1;
      if (n === 3) s.multikills.k3 += 1;
      else if (n === 4) s.multikills.k4 += 1;
      else if (n >= 5) s.multikills.k5 += 1;
    }

    for (const c of findClutches(players, round, kills)) {
      const s = stats.get(c.playerId)!;
      s.clutchAttempts += 1;
      s.clutchExpected += CLUTCH_ODDS[Math.min(c.enemies, CLUTCH_ODDS.length - 1)];
      if (c.won) s.clutchWins += 1;
    }
  }
  return stats;
}

interface Clutch {
  playerId: string;
  enemies: number;
  won: boolean;
}

/**
 * 1vX anları: bir takımda tek oyuncu kaldığı ve en az bir rakibin yaşadığı an.
 * Oyuncu sonradan ölse de deneme sayılır; yalnızca kazanılanları saymak oranı
 * yapay olarak %100'e iter.
 */
function findClutches(
  players: readonly TimelinePlayer[],
  round: TimelineRound,
  kills: readonly Kill[]
): Clutch[] {
  const alive = new Map<string, Set<string>>();
  for (const p of players) {
    if (!alive.has(p.team)) alive.set(p.team, new Set());
    alive.get(p.team)!.add(p.id);
  }
  const found = new Map<string, Clutch>();
  for (const k of kills) {
    if (round.endMs !== undefined && k.timeMs > round.endMs) break;
    if (k.spike) continue; // spike patladıysa round zaten bitmiştir
    for (const [team, members] of alive) {
      if (!members.delete(k.victim) || members.size !== 1 || found.has(team)) continue;
      const enemies = [...alive].reduce((n, [t, m]) => (t === team ? n : n + m.size), 0);
      if (enemies === 0) continue;
      const [playerId] = members;
      found.set(team, { playerId, enemies, won: round.winner === team });
    }
  }
  return [...found.values()];
}
