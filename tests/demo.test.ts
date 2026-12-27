import { describe, expect, test } from "vitest";
import { playerFindings, teamFindings } from "@/lib/analysis/findings";
import { playerFits, suggestLineup } from "@/lib/analysis/lineup";
import { computePlayerMetrics } from "@/lib/analysis/player-metrics";
import { gamePlan } from "@/lib/analysis/scouting";
import { computeTeamMetrics } from "@/lib/analysis/team-metrics";
import { buildDemo, DEMO_TEAM_ID, isDemoTeam } from "@/lib/demo/demo";
import { agentRole, siteCount } from "@/lib/domain/game";
import { resultOf, type Match } from "@/lib/domain/types";

const NOW = new Date("2026-11-20T09:00:00.000Z");
const { teams, matches } = buildDemo(NOW);
const own = teams.find((t) => t.kind === "own")!;
const opponent = teams.find((t) => t.kind === "opponent")!;
const matchesOf = (teamId: string) => matches.filter((m) => m.teamId === teamId);

const total = (m: Match, get: (p: Match["playerStats"][number]) => number | undefined) =>
  m.playerStats.reduce((sum, p) => sum + (get(p) ?? 0), 0);

test("aynı tarihle her zaman aynı veri", () => {
  expect(buildDemo(NOW)).toEqual({ teams, matches });
});

test("bir kendi takımı, bir rakip; kimlikler tekil ve demo diye tanınır", () => {
  expect(teams).toHaveLength(2);
  expect(own.id).toBe(DEMO_TEAM_ID);
  for (const t of teams) {
    expect(isDemoTeam(t.id)).toBe(true);
    expect(t.players).toHaveLength(5);
    expect(matchesOf(t.id).length).toBeGreaterThanOrEqual(8);
  }
  expect(isDemoTeam("team-1")).toBe(false);
  expect(new Set(matches.map((m) => m.id)).size).toBe(matches.length);
});

test("maçlar verilen tarihten önce oynanmış görünür", () => {
  for (const m of matches) {
    expect(m.date < NOW.toISOString()).toBe(true);
    expect(m.source).toBe("demo");
  }
});

describe.each(matches.map((m) => [m.id, m] as const))("%s", (_id, m) => {
  const rounds = m.rounds!;

  test("skor roundlardan çıkar ve maç kurala göre biter", () => {
    const won = rounds.filter((r) => r.won).length;
    expect([m.roundsWon, m.roundsLost]).toEqual([won, rounds.length - won]);
    expect(m.result).toBe(resultOf(m.roundsWon, m.roundsLost));
    expect(rounds.map((r) => r.number)).toEqual(rounds.map((_, i) => i + 1));
    // 13'e ulaşan kazanır; 12-12'den sonra iki fark gerekir
    const [high, low] = [Math.max(won, rounds.length - won), Math.min(won, rounds.length - won)];
    expect(low <= 11 ? high === 13 : high === low + 2).toBe(true);
  });

  test("taraflar 12. round'dan sonra değişir", () => {
    const first = rounds.slice(0, 12).map((r) => r.side);
    expect(new Set(first)).toEqual(new Set([m.startedSide]));
    const second = new Set(rounds.slice(12, 24).map((r) => r.side));
    expect(second.size).toBe(1);
    expect(second.has(m.startedSide)).toBe(false);
  });

  test("oyuncu toplamları roundlarla uyumlu", () => {
    const opened = rounds.filter((r) => r.firstKillByUs === true).length;
    const conceded = rounds.filter((r) => r.firstKillByUs === false).length;
    expect(total(m, (p) => p.firstKills)).toBe(opened);
    expect(total(m, (p) => p.firstDeaths)).toBe(conceded);
    expect(opened + conceded).toBeLessThanOrEqual(rounds.length);
    for (const p of m.playerStats) {
      expect(p.firstKills).toBeLessThanOrEqual(p.kills);
      expect(p.firstDeaths).toBeLessThanOrEqual(p.deaths);
      expect(p.tradedDeaths).toBeLessThanOrEqual(p.deaths);
      expect(p.tradeKills).toBeLessThanOrEqual(p.kills);
      expect(p.clutchWins).toBeLessThanOrEqual(p.clutchAttempts!);
      expect(p.deaths).toBeLessThanOrEqual(rounds.length);
      expect(p.kastPct).toBeGreaterThanOrEqual(0);
      expect(p.kastPct).toBeLessThanOrEqual(100);
    }
  });

  test("oyuncular kadroda, ajanlar ve bölgeler gerçek", () => {
    const team = teams.find((t) => t.id === m.teamId)!;
    const roster = new Set(team.players.map((p) => p.id));
    for (const p of m.playerStats) {
      expect(roster.has(p.playerId)).toBe(true);
      expect(agentRole(p.agent)).not.toBeNull();
    }
    const sites = ["A", "B", "C"].slice(0, siteCount(m.map) ?? 0);
    for (const r of rounds) {
      expect(Boolean(r.site)).toBe(Boolean(r.plantedBy));
      if (r.site) expect(sites).toContain(r.site);
      if (r.plantedBy) expect(r.plantedBy).toBe(r.side === "attack" ? "us" : "them");
      const opener = r.firstKillPlayerId ?? r.firstDeathPlayerId;
      if (opener) expect(roster.has(opener)).toBe(true);
    }
  });
});

test("kurulan spike'a karşı savunma yalnızca çözerek kazanır", () => {
  const odd = matches
    .flatMap((m) => m.rounds!)
    .filter((r) => r.plantedBy && r.won === (r.side === "defense") && r.winMethod !== "defuse");
  expect(odd).toHaveLength(0);
});

test("plant yokken sonuç plant gerektirmez", () => {
  const unplanted = matches.flatMap((m) => m.rounds!).filter((r) => !r.plantedBy);
  expect(unplanted.length).toBeGreaterThan(0);
  for (const r of unplanted) expect(["elimination", "time"]).toContain(r.winMethod);
});

describe("analiz örneği", () => {
  const ownMatches = matchesOf(own.id);

  test("bilerek verilen zayıflıklar bulunur", () => {
    const ids = teamFindings(computeTeamMetrics(ownMatches)).map((f) => f.id);
    expect(ids).toContain("team-pistol");
    expect(ids.some((id) => id.endsWith("-Bind"))).toBe(true);
    expect(ids).toContain("map-sites-Sunset");
  });

  test("oyuncu bulgusu, dizilim ve rakip planı da dolu gelir", () => {
    const players = computePlayerMetrics(own, ownMatches);
    expect(playerFindings(players).length).toBeGreaterThan(0);
    expect(suggestLineup(playerFits(players, ownMatches)).ok).toBe(true);
    expect(gamePlan(computeTeamMetrics(matchesOf(opponent.id))).length).toBeGreaterThan(0);
  });
});
