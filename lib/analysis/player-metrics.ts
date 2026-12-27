// Oyuncu metrikleri.
import type { Match, Player, PlayerMatchStats, Team } from "../domain/types";
import { ROLE_TYPICAL, type RoleTypical } from "./benchmarks";
import { extractFacts } from "./facts";
import { mean, rate, scale, type Rate } from "./stats";

export interface Average {
  value: number | null;
  matches: number;
  rounds: number;
}

export interface ProfileAxis {
  key: "aim" | "decisions" | "impact" | "opening" | "teamplay";
  label: string;
  help: string;
  /** 0-100; veri yoksa null (0 değil). */
  value: number | null;
}

export interface PlayerMetrics {
  player: Player;
  matches: number;
  rounds: number;
  kills: number;
  deaths: number;
  assists: number;
  /** Kill / ölüm; hiç ölmediyse null. */
  kd: number | null;
  acs: Average;
  adr: Average;
  hsPct: Average;
  kast: Average;
  /** Round başına ilk kill / ilk ölüm. */
  firstKill: Rate;
  firstDeath: Rate;
  /** Girdiği açılış düellolarını kazanma oranı. */
  openingDuel: Rate;
  tradedDeath: Rate;
  clutch: Rate;
  /** Aynı 1vX durumlarında ortalama bir oyuncunun kazanacağı sayı. */
  clutchExpected: number | null;
  multikillsPerMatch: Rate;
  damagePer1000: number | null;
  assistsPerRound: number | null;
  aim: number | null;
  decisions: number | null;
  /** İki puan arasında belirgin fark varsa geride kalan taraf. */
  imbalance: "aim" | "decisions" | null;
  profile: ProfileAxis[];
}

interface Row {
  ps: PlayerMatchStats;
  rounds: number;
}

export function computePlayerMetrics(team: Team, matches: readonly Match[]): PlayerMetrics[] {
  const rows = new Map<string, Row[]>();
  for (const m of matches) {
    const rounds = extractFacts(m).rounds.played;
    for (const ps of m.playerStats)
      rows.set(ps.playerId, [...(rows.get(ps.playerId) ?? []), { ps, rounds }]);
  }
  return team.players.map((p) => playerMetrics(p, rows.get(p.id) ?? []));
}

const IMBALANCE_ROUNDS = 150;
const IMBALANCE_GAP = 25;

const imbalanceOf = (aim: number, decisions: number): PlayerMetrics["imbalance"] =>
  Math.abs(aim - decisions) < IMBALANCE_GAP ? null : aim < decisions ? "aim" : "decisions";

const around = (v: number | null, middle: number, reach: number): number | null =>
  v === null ? null : scale(v, middle - reach, middle + reach);

/** Kafa vuruşu, hasar ve çoklu kill'den 0-100 puan; 50, `typical` ortalamasıdır. */
export const aimScore = (
  hsPct: number | null,
  adr: number | null,
  multikills: number | null,
  typical: RoleTypical
): number | null =>
  mean(
    [
      around(hsPct, 23, 15),
      around(adr, typical.adr, 40),
      around(multikills, typical.multikills, typical.multikills),
    ].filter((v): v is number => v !== null)
  );

function playerMetrics(player: Player, rows: readonly Row[]): PlayerMetrics {
  const total = (get: (r: Row) => number) => rows.reduce((sum, r) => sum + get(r), 0);
  const rounds = total((r) => r.rounds);
  const kills = total((r) => r.ps.kills);
  const deaths = total((r) => r.ps.deaths);
  const assists = total((r) => r.ps.assists);

  /** Round sayısıyla ağırlıklı ortalama; yalnızca verisi olan maçlar. */
  const average = (get: (ps: PlayerMatchStats) => number | undefined): Average => {
    const known = rows.filter((r) => get(r.ps) !== undefined);
    const weight = known.reduce((sum, r) => sum + r.rounds, 0);
    const value = known.reduce((sum, r) => sum + get(r.ps)! * r.rounds, 0);
    return { value: weight > 0 ? value / weight : null, matches: known.length, rounds: weight };
  };
  /** Toplam / toplam; payı ya da paydası bilinmeyen maç atlanır. */
  const ratio = (
    num: (r: Row) => number | undefined,
    den: (r: Row) => number | undefined
  ): Rate => {
    const known = rows.filter((r) => num(r) !== undefined && (den(r) ?? 0) > 0);
    return rate(
      known.reduce((sum, r) => sum + num(r)!, 0),
      known.reduce((sum, r) => sum + den(r)!, 0),
      known.length
    );
  };

  const acs = average((p) => p.acs);
  const adr = average((p) => p.adr);
  const hsPct = average((p) => p.hsPct);
  const kast = average((p) => p.kastPct);
  const firstKill = ratio((r) => r.ps.firstKills, (r) => r.rounds);
  const firstDeath = ratio((r) => r.ps.firstDeaths, (r) => r.rounds);
  const openingDuel = ratio(
    (r) => (r.ps.firstDeaths === undefined ? undefined : r.ps.firstKills),
    (r) => (r.ps.firstKills ?? 0) + (r.ps.firstDeaths ?? 0)
  );
  const tradedDeath = ratio((r) => r.ps.tradedDeaths, (r) => r.ps.deaths);
  const clutch = ratio(
    (r) => r.ps.clutchWins,
    (r) => r.ps.clutchAttempts
  );
  // Beklenen sayı elle girilen maçlarda bilinmez; eksikse karşılaştırma yapılmaz
  const clutchRows = rows.filter((r) => (r.ps.clutchAttempts ?? 0) > 0);
  const clutchExpected =
    clutchRows.length > 0 && clutchRows.every((r) => r.ps.clutchExpected !== undefined)
      ? clutchRows.reduce((sum, r) => sum + r.ps.clutchExpected!, 0)
      : null;
  const multikillsPerMatch = ratio(
    (r) => (r.ps.multikills ? r.ps.multikills.k3 + r.ps.multikills.k4 + r.ps.multikills.k5 : undefined),
    () => 1
  );
  const economy = ratio(
    (r) => (r.ps.adr === undefined ? undefined : r.ps.adr * r.rounds),
    (r) => r.ps.creditsSpent
  );

  const known = (...values: (number | null)[]) =>
    mean(values.filter((v): v is number => v !== null));
  const scaled = (v: number | null, lo: number, hi: number) =>
    v === null ? null : scale(v, lo, hi);

  // Nişan: isabet ve verilen hasar. Karar: hayatta kalma, katkı, takas mesafesi.
  // Ölçekler, rolünün ortalamasındaki bir oyuncu 50 puan alacak şekilde seçildi.
  const typical = ROLE_TYPICAL[player.role];
  const aim = aimScore(hsPct.value, adr.value, multikillsPerMatch.value, typical);
  const earlyDeath = around(firstDeath.value, typical.firstDeath, 0.08);
  const decisions = known(
    around(kast.value, 71, 13),
    earlyDeath === null ? null : 100 - earlyDeath,
    around(tradedDeath.value, 0.2, 0.15)
  );
  const complete = [hsPct.value, adr.value, kast.value, firstDeath.value, tradedDeath.value].every(
    (v) => v !== null
  );

  return {
    player,
    matches: rows.length,
    rounds,
    kills,
    deaths,
    assists,
    kd: deaths > 0 ? kills / deaths : null,
    acs,
    adr,
    hsPct,
    kast,
    firstKill,
    firstDeath,
    openingDuel,
    tradedDeath,
    clutch,
    clutchExpected,
    multikillsPerMatch,
    damagePer1000: economy.value === null ? null : economy.value * 1000,
    assistsPerRound: rounds > 0 ? assists / rounds : null,
    aim,
    decisions,
    imbalance: complete && rounds >= IMBALANCE_ROUNDS ? imbalanceOf(aim!, decisions!) : null,
    profile: [
      {
        key: "aim",
        label: "Nişan",
        help: "Kafa vuruş oranı, round başına hasar ve çoklu kill'lerden.",
        value: aim,
      },
      {
        key: "decisions",
        label: "Karar",
        help: "KAST, erken ölmeme ve takas edilebilir yerde durma.",
        value: decisions,
      },
      {
        key: "impact",
        label: "Etki",
        help: "Ortalama combat score (ACS).",
        value: scaled(acs.value, 130, 295),
      },
      {
        key: "opening",
        label: "Açılış",
        help: "Round başına ilk kill sayısı.",
        value: scaled(firstKill.value, 0.02, 0.18),
      },
      {
        key: "teamplay",
        label: "Takım oyunu",
        help: "Ölümlerin takas edilme oranı ve asist üretimi.",
        value: known(
          scaled(tradedDeath.value, 0.05, 0.35),
          rounds > 0 ? scale(assists / rounds, 0.05, 0.5) : null
        ),
      },
    ],
  };
}
