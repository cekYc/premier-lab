// Metrikleri maçlardan geçirmeden, doğrudan sayılarla kuran yardımcılar.
import { TEAM_BENCHMARKS, type RateKey } from "@/lib/analysis/benchmarks";
import type { PlayerMetrics } from "@/lib/analysis/player-metrics";
import { rate, type Rate } from "@/lib/analysis/stats";
import type { MapMetrics, SiteSpread, TeamMetrics } from "@/lib/analysis/team-metrics";
import type { Role } from "@/lib/domain/types";

export const NO_DATA: Rate = rate(0, 0, 0);

const RATE_KEYS = Object.keys(TEAM_BENCHMARKS) as RateKey[];

/** Yalnızca verilen oranları bilinen takım; gerisi "veri yok". */
export function teamMetrics(
  rates: Partial<Record<RateKey, Rate>> = {},
  maps: MapMetrics[] = []
): TeamMetrics {
  const all = Object.fromEntries(RATE_KEYS.map((k) => [k, rates[k] ?? NO_DATA]));
  return {
    matches: 10,
    wins: 5,
    losses: 5,
    draws: 0,
    rates: all as Record<RateKey, Rate>,
    maps,
    form: [],
  };
}

/** Her oranı tam ortalamada olan takım. */
export const averageRates = (den = 100, matches = 10): Record<RateKey, Rate> =>
  Object.fromEntries(
    RATE_KEYS.map((k) => [k, rate(TEAM_BENCHMARKS[k].typical * den, den, matches)])
  ) as Record<RateKey, Rate>;

export function mapMetrics(map: string, fields: Partial<MapMetrics> = {}): MapMetrics {
  return {
    map,
    matches: 3,
    wins: 0,
    losses: 0,
    draws: 0,
    round: NO_DATA,
    attack: NO_DATA,
    defense: NO_DATA,
    sites: null,
    ...fields,
  };
}

/** `counts` çoktan aza yazılmalı, `sites` haritadaki bölge sayısıdır. */
export function siteSpread(counts: Record<string, number>, sites: number): SiteSpread {
  const list = Object.entries(counts).map(([site, count]) => ({ site, count }));
  const total = list.reduce((sum, c) => sum + c.count, 0);
  return { counts: list, total, top: list[0].site, topShare: list[0].count / total, sites };
}

/** Oynamış ama hiçbir ayrıntısı bilinmeyen oyuncu; bilinenler `fields` ile eklenir. */
export function playerMetrics(
  id: string,
  role: Role,
  fields: Partial<PlayerMetrics> = {}
): PlayerMetrics {
  const unknown = { value: null, matches: 0, rounds: 0 };
  return {
    player: { id, name: `Oyuncu ${id}`, role, agentPool: [] },
    matches: 5,
    rounds: 100,
    kills: 0,
    deaths: 0,
    assists: 0,
    kd: null,
    acs: unknown,
    adr: unknown,
    hsPct: unknown,
    kast: unknown,
    firstKill: NO_DATA,
    firstDeath: NO_DATA,
    openingDuel: NO_DATA,
    tradedDeath: NO_DATA,
    clutch: NO_DATA,
    clutchExpected: null,
    multikillsPerMatch: NO_DATA,
    damagePer1000: null,
    assistsPerRound: null,
    aim: null,
    decisions: null,
    imbalance: null,
    profile: [],
    ...fields,
  };
}
