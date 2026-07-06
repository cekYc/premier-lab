// Manuel maç formu gövdesini ayrıştırır — POST (yeni) ve PUT (düzenleme)
// aynı doğrulamayı paylaşır.
import { MatchType, PlayerMatchStats, RoundSummary } from "./types";

const toNum = (v: unknown): number | undefined => {
  if (v === "" || v === null || v === undefined) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export interface ParsedMatchInput {
  date: string;
  map: string;
  opponent: string;
  matchType: MatchType;
  roundsWon: number;
  roundsLost: number;
  result: "win" | "loss" | "draw";
  summary: RoundSummary;
  playerStats: PlayerMatchStats[];
  notes?: string;
}

export function parseMatchInput(
  b: Record<string, unknown>
): { ok: true; value: ParsedMatchInput } | { ok: false; error: string } {
  const roundsWon = toNum(b.roundsWon);
  const roundsLost = toNum(b.roundsLost);
  if (roundsWon === undefined || roundsLost === undefined || !b.map || !b.opponent)
    return { ok: false, error: "Harita, rakip ve skor zorunlu." };

  const s = (b.summary ?? {}) as Record<string, unknown>;
  const summary: RoundSummary = {
    pistolsWon: toNum(s.pistolsWon),
    pistolsPlayed: toNum(s.pistolsPlayed),
    attackWon: toNum(s.attackWon),
    attackPlayed: toNum(s.attackPlayed),
    defenseWon: toNum(s.defenseWon),
    defensePlayed: toNum(s.defensePlayed),
    ecoWon: toNum(s.ecoWon), ecoPlayed: toNum(s.ecoPlayed),
    forceWon: toNum(s.forceWon), forcePlayed: toNum(s.forcePlayed),
    fullWon: toNum(s.fullWon), fullPlayed: toNum(s.fullPlayed),
    plantsFor: toNum(s.plantsFor), postPlantWon: toNum(s.postPlantWon),
    plantsAgainst: toNum(s.plantsAgainst), retakesWon: toNum(s.retakesWon),
    siteHits:
      s.siteHits && typeof s.siteHits === "object"
        ? (s.siteHits as Record<string, number>)
        : undefined,
  };

  const playerStats: PlayerMatchStats[] = ((b.playerStats ?? []) as Record<string, unknown>[])
    .filter((p) => p.playerId)
    .map((p) => ({
      playerId: String(p.playerId),
      agent: p.agent ? String(p.agent) : undefined,
      kills: toNum(p.kills) ?? 0,
      deaths: toNum(p.deaths) ?? 0,
      assists: toNum(p.assists) ?? 0,
      acs: toNum(p.acs),
      adr: toNum(p.adr),
      hsPct: toNum(p.hsPct),
      kastPct: toNum(p.kastPct),
      firstKills: toNum(p.firstKills),
      firstDeaths: toNum(p.firstDeaths),
      tradedDeaths: toNum(p.tradedDeaths),
      clutchAttempts: toNum(p.clutchAttempts),
      clutchWins: toNum(p.clutchWins),
    }));

  return {
    ok: true,
    value: {
      date: b.date ? new Date(String(b.date)).toISOString() : new Date().toISOString(),
      map: String(b.map).trim(),
      opponent: String(b.opponent).trim(),
      matchType: ["premier", "scrim", "tournament"].includes(String(b.matchType))
        ? (b.matchType as MatchType)
        : "other",
      roundsWon,
      roundsLost,
      result: roundsWon > roundsLost ? "win" : roundsWon < roundsLost ? "loss" : "draw",
      summary,
      playerStats,
      notes: b.notes ? String(b.notes) : undefined,
    },
  };
}
