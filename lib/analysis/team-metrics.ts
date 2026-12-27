// Takım metrikleri: maçlardan oranlar, harita tablosu ve form.
import { siteCount } from "../domain/game";
import type { Match, MatchResult } from "../domain/types";
import type { RateKey } from "./benchmarks";
import { extractFacts, type MatchFacts, type Tally } from "./facts";
import { evidence, probGap, RateSum, type Rate } from "./stats";

export interface SiteSpread {
  /** Bölge → plant (ya da elle girilen hücum) sayısı, çoktan aza. */
  counts: { site: string; count: number }[];
  total: number;
  top: string;
  topShare: number;
  /** Haritadaki bölge sayısı: eşit dağılımda her birinin payı 1/n olurdu. */
  sites: number;
}

export interface MapMetrics {
  map: string;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  round: Rate;
  attack: Rate;
  defense: Rate;
  sites: SiteSpread | null;
}

export interface FormPoint {
  id: string;
  date: string;
  map: string;
  opponent: string;
  result: MatchResult;
  won: number;
  lost: number;
}

export interface TeamMetrics {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  rates: Record<RateKey, Rate>;
  maps: MapMetrics[];
  /** Eskiden yeniye. */
  form: FormPoint[];
}

const PICK: Record<Exclude<RateKey, "openingRate" | "trade">, (f: MatchFacts) => Tally | undefined> = {
  round: (f) => f.rounds,
  attack: (f) => f.attack,
  defense: (f) => f.defense,
  pistol: (f) => f.pistol,
  afterPistol: (f) => f.afterPistolWin,
  evenBuy: (f) => f.evenBuy,
  antiEco: (f) => f.antiEco,
  full: (f) => f.buys.full,
  force: (f) => f.buys.force,
  eco: (f) => f.buys.eco,
  postPlant: (f) => f.postPlant,
  retake: (f) => f.retake,
  openingWon: (f) => f.openingWon,
  openingLost: (f) => f.openingLost,
};

/** İlk kill'in kimden geldiği bilinen roundların kaçında bizden geldi. */
const openingShare = (f: MatchFacts): Tally | undefined =>
  f.openingWon && f.openingLost
    ? { won: f.openingWon.played, played: f.openingWon.played + f.openingLost.played }
    : undefined;

/** Takım ölümlerinin kaçı takas edildi (yalnızca verisi olan oyuncular). */
const tradedDeaths = (f: MatchFacts): Tally | undefined => {
  const known = f.match.playerStats.filter((p) => p.tradedDeaths !== undefined);
  if (known.length === 0) return undefined;
  return {
    won: known.reduce((sum, p) => sum + p.tradedDeaths!, 0),
    played: known.reduce((sum, p) => sum + p.deaths, 0),
  };
};

/** `matches` yeniden eskiye sıralı olmalı (listMatches çıktısı). */
export function computeTeamMetrics(matches: readonly Match[]): TeamMetrics {
  const facts = matches.map(extractFacts);
  const sum = (pick: (f: MatchFacts) => Tally | undefined): Rate => {
    const total = new RateSum();
    for (const f of facts) total.add(pick(f));
    return total.rate;
  };
  const rates = Object.fromEntries(
    Object.entries(PICK).map(([key, pick]) => [key, sum(pick)])
  ) as Record<keyof typeof PICK, Rate>;

  const count = (r: MatchResult) => matches.filter((m) => m.result === r).length;
  return {
    matches: matches.length,
    wins: count("win"),
    losses: count("loss"),
    draws: count("draw"),
    rates: { ...rates, openingRate: sum(openingShare), trade: sum(tradedDeaths) },
    maps: mapMetrics(facts),
    form: [...matches].reverse().map((m) => ({
      id: m.id,
      date: m.date,
      map: m.map,
      opponent: m.opponent,
      result: m.result,
      won: m.roundsWon,
      lost: m.roundsLost,
    })),
  };
}

function mapMetrics(facts: readonly MatchFacts[]): MapMetrics[] {
  const byMap = new Map<string, MatchFacts[]>();
  for (const f of facts) byMap.set(f.match.map, [...(byMap.get(f.match.map) ?? []), f]);

  return [...byMap]
    .map(([map, group]) => {
      const sum = (pick: (f: MatchFacts) => Tally | undefined): Rate => {
        const total = new RateSum();
        for (const f of group) total.add(pick(f));
        return total.rate;
      };
      const count = (r: MatchResult) => group.filter((f) => f.match.result === r).length;
      return {
        map,
        matches: group.length,
        wins: count("win"),
        losses: count("loss"),
        draws: count("draw"),
        round: sum((f) => f.rounds),
        attack: sum((f) => f.attack),
        defense: sum((f) => f.defense),
        sites: siteSpread(map, group),
      };
    })
    .sort((a, b) => b.matches - a.matches || a.map.localeCompare(b.map, "tr"));
}

function siteSpread(map: string, group: readonly MatchFacts[]): SiteSpread | null {
  const totals = new Map<string, number>();
  for (const f of group)
    for (const [site, n] of Object.entries(f.sites)) totals.set(site, (totals.get(site) ?? 0) + n);
  const counts = [...totals]
    .filter(([, n]) => n > 0)
    .map(([site, count]) => ({ site, count }))
    .sort((a, b) => b.count - a.count || a.site.localeCompare(b.site));
  const total = counts.reduce((acc, c) => acc + c.count, 0);
  if (total === 0) return null;
  return {
    counts,
    total,
    top: counts[0].site,
    topShare: counts[0].count / total,
    sites: Math.max(siteCount(map) ?? 2, counts.length),
  };
}

// ─── Eğilim ────────────────────────────────────────────────────────────────

export interface Trend {
  /** Karşılaştırılan iki dilimin her birindeki maç sayısı. */
  size: number;
  rows: TrendRow[];
}

export interface TrendRow {
  key: RateKey;
  recent: Rate;
  previous: Rate;
  /** Değişim maçtan maça olağan dalgalanmanın ötesinde mi? */
  real: boolean;
}

const TREND_KEYS: RateKey[] = ["round", "attack", "defense", "pistol", "trade"];
const TREND_MIN = 3;
const TREND_MAX = 8;
/** Beş satır birlikte bakıldığı için tek satırda aranan kesinlik yüksektir. */
const TREND_CERTAINTY = 0.98;

function isRealChange(a: Rate, b: Rate): boolean {
  const [high, low] = a.value! >= b.value! ? [a, b] : [b, a];
  // Hangi dilimin yüksek olduğuna veriye bakıp karar verildi: iki yönlü sınama
  return 1 - 2 * (1 - probGap(evidence(high), evidence(low))) >= TREND_CERTAINTY;
}

/** Son N maç ile ondan önceki N maç. İki dilim her zaman eşit büyüklüktedir. */
export function computeTrend(matches: readonly Match[]): Trend | null {
  const size = Math.min(Math.floor(matches.length / 2), TREND_MAX);
  if (size < TREND_MIN) return null;
  const recent = computeTeamMetrics(matches.slice(0, size)).rates;
  const previous = computeTeamMetrics(matches.slice(size, size * 2)).rates;
  const rows = TREND_KEYS.filter(
    (k) => recent[k].value !== null && previous[k].value !== null
  ).map((key) => ({
    key,
    recent: recent[key],
    previous: previous[key],
    real: isRealChange(recent[key], previous[key]),
  }));
  return rows.length > 0 ? { size, rows } : null;
}
