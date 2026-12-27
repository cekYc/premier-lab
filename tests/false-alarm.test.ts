import { describe, expect, test } from "vitest";
import { diagnose, type Finding } from "@/lib/analysis/findings";
import { computePlayerMetrics } from "@/lib/analysis/player-metrics";
import { computeTeamMetrics, computeTrend } from "@/lib/analysis/team-metrics";
import type { Match } from "@/lib/domain/types";
import { chance, seeded, type Random } from "./helpers/random";
import { AVERAGE_TEAM, averageSeason } from "./helpers/season";

const REPORTS = 300;

const report = (matches: Match[]): Finding[] =>
  diagnose(computeTeamMetrics(matches), computePlayerMetrics(AVERAGE_TEAM, matches));

/** Verilen koşulu sağlayan raporların payı. */
function share(size: number, keep: (matches: Match[]) => boolean, change = (_r: Random, m: Match) => m) {
  const random = seeded(size);
  let hits = 0;
  for (let i = 0; i < REPORTS; i++)
    if (keep(averageSeason(random, size).map((m) => change(random, m)))) hits += 1;
  return hits / REPORTS;
}

describe("tamamen ortalama takım ve oyuncular", () => {
  test.each([5, 8, 12])("%i maçta raporların çoğu boş kalır", (size) => {
    expect(share(size, (m) => report(m).length > 0)).toBeLessThan(0.3);
    expect(share(size, (m) => report(m).some((f) => f.certainty !== "düşük"))).toBeLessThan(0.06);
  });

  test("gidişat paneli olağan dalgalanmayı değişim diye göstermez", () => {
    expect(share(10, (m) => computeTrend(m)!.rows.some((r) => r.real))).toBeLessThan(0.15);
  });
});

test("gerçekten zayıf pistol 12 maçta çoğunlukla bulunur", () => {
  const weakPistol = (random: Random, m: Match): Match => ({
    ...m,
    rounds: m.rounds!.map((r) => (r.number === 1 || r.number === 13 ? { ...r, won: chance(random, 0.2) } : r)),
  });
  expect(share(12, (m) => report(m).some((f) => f.id === "team-pistol"), weakPistol)).toBeGreaterThan(0.6);
});
