import { describe, expect, test } from "vitest";
import { playerFits, suggestLineup, type PlayerFit } from "@/lib/analysis/lineup";
import { computePlayerMetrics, type PlayerMetrics } from "@/lib/analysis/player-metrics";
import { rate } from "@/lib/analysis/stats";
import { ROLES, type Role } from "@/lib/domain/types";
import { match, playerStats } from "./helpers/match";
import { playerMetrics } from "./helpers/metrics";
import { chance, pickOne, seeded, type Random } from "./helpers/random";

type Scores = Partial<Record<Role, number>>;

/** Yazılmayan rolün puanı bilinmiyor (null). */
function fit(id: string, role: Role, scores: Scores, matches = 5): PlayerFit {
  const fits = Object.fromEntries(
    ROLES.map((r) => [r, { score: scores[r] ?? null, strengths: [], experience: 0 }])
  ) as unknown as PlayerFit["fits"];
  return { metrics: playerMetrics(id, role, { matches }), fits, best: null };
}

const allRoles = (score: number): Scores => Object.fromEntries(ROLES.map((r) => [r, score]));
const idOf = (p: PlayerFit) => p.metrics.player.id;

/** Mevcut rolünde kalan oyuncu 4 puan önde başlar (KEEP_ROLE_BONUS). */
const valueIn = (p: PlayerFit, role: Role): number | null => {
  const { score } = p.fits[role];
  return score === null ? null : score + (p.metrics.player.role === role ? 4 : 0);
};

/** Bütün dizilimleri tek tek dener; en iyi toplam, hiçbiri olmuyorsa null. */
function bruteForce(players: readonly PlayerFit[], slot = 0): number | null {
  if (slot === ROLES.length) return 0;
  let best: number | null = null;
  for (const p of players) {
    const value = valueIn(p, ROLES[slot]);
    if (value === null) continue;
    const rest = bruteForce(players.filter((x) => x !== p), slot + 1);
    if (rest !== null && (best === null || value + rest > best)) best = value + rest;
  }
  return best;
}

const randomRoster = (random: Random, size: number, unknownShare: number): PlayerFit[] =>
  Array.from({ length: size }, (_, i) =>
    fit(
      `p${i}`,
      pickOne(random, ROLES),
      Object.fromEntries(
        ROLES.filter(() => !chance(random, unknownShare)).map((r) => [r, Math.floor(random() * 101)])
      )
    )
  );

describe("dizilim önerisi", () => {
  test("rastgele kadrolarda kaba kuvvetle aynı sonuç", () => {
    const random = seeded(11);
    let impossible = 0;
    for (let i = 0; i < 60; i++) {
      const players = randomRoster(random, 5 + (i % 3), i % 2 === 0 ? 0.1 : 0.45);
      const expected = bruteForce(players);
      const result = suggestLineup(players);
      expect(result.ok).toBe(expected !== null);
      if (!result.ok) {
        impossible += 1;
        expect(result.reason).toBe("data");
        continue;
      }
      expect(result.slots.map((s) => s.role)).toEqual(ROLES);
      expect(new Set(result.slots.map((s) => idOf(s.player))).size).toBe(5);
      for (const s of result.slots) expect(s.score).toBe(s.player.fits[s.role].score);
      const objective = result.slots.reduce((sum, s) => sum + valueIn(s.player, s.role)!, 0);
      expect(objective).toBeCloseTo(expected!, 8);
      expect(result.total).toBeCloseTo(result.slots.reduce((sum, s) => sum + s.score, 0), 8);
    }
    expect(impossible).toBeGreaterThan(0); // iki durum da sınandı
    expect(impossible).toBeLessThan(60);
  });

  test("beşten az oyuncuyla öneri yok", () => {
    const four = ROLES.slice(0, 4).map((r, i) => fit(`p${i}`, r, allRoles(50)));
    expect(suggestLineup(four)).toEqual({ ok: false, reason: "players", ready: 4 });
  });

  test("kimsenin puanı bilinmeyen role oyuncu uydurulmaz", () => {
    const noSentinel = { duelist: 50, initiator: 50, controller: 50, flex: 50 };
    const players = [
      ...Array.from({ length: 5 }, (_, i) => fit(`p${i}`, "flex", noSentinel)),
      fit("p5", "flex", {}),
    ];
    expect(suggestLineup(players)).toEqual({ ok: false, reason: "data", ready: 5 });
  });

  test("küçük fark için rol değiştirilmez, büyük fark için değiştirilir", () => {
    const roster = (gain: number) => [
      fit("p1", "duelist", { ...allRoles(50), initiator: 50 + gain }),
      fit("p2", "initiator", allRoles(50)),
      fit("p3", "controller", allRoles(50)),
      fit("p4", "sentinel", allRoles(50)),
      fit("p5", "flex", allRoles(50)),
    ];
    // İki kişi yer değiştirince 2 × 4 puanlık pay kaybedilir
    expect(suggestLineup(roster(7))).toMatchObject({ ok: true, changes: 0, total: 250 });
    const swapped = suggestLineup(roster(9));
    expect(swapped).toMatchObject({ ok: true, changes: 2, total: 259 });
    expect(swapped.ok && swapped.slots.map((s) => idOf(s.player))).toEqual(["p2", "p1", "p3", "p4", "p5"]);
  });

  test("14 kişilik kadroda her rolün uzmanı bulunur", () => {
    const experts = ROLES.map((r) => fit(`uzman-${r}`, "flex", { ...allRoles(40), [r]: 95 }));
    const others = Array.from({ length: 9 }, (_, i) => fit(`p${i}`, "flex", allRoles(60)));
    const result = suggestLineup([...others.slice(0, 5), ...experts, ...others.slice(5)]);
    expect(result.ok && result.slots.map((s) => idOf(s.player))).toEqual(
      ROLES.map((r) => `uzman-${r}`)
    );
    expect(result).toMatchObject({ ok: true, total: 475 });
  });
});

describe("bugünkü dizilim", () => {
  const current = (players: PlayerFit[]) => {
    const result = suggestLineup(players);
    return result.ok ? result.current : null;
  };

  test("iki Duelist var, Sentinel yok: eksik rol söylenir", () => {
    const roles: Role[] = ["duelist", "duelist", "initiator", "controller", "flex"];
    const players = roles.map((r, i) => fit(`p${i}`, r, allRoles(50)));
    expect(current(players)).toEqual({ complete: false, missing: ["sentinel"], unproven: [] });
  });

  test("toplam, herkesin kendi rolündeki puanıdır", () => {
    const players = ROLES.map((r, i) => fit(`p${i}`, r, { ...allRoles(90), [r]: 40 + i }));
    expect(current(players)).toEqual({ complete: true, total: 40 + 41 + 42 + 43 + 44 });
  });

  test("aynı rolde iki kişi varsa çok oynayan sayılır", () => {
    const players = [
      fit("yedek", "duelist", allRoles(90), 3),
      ...ROLES.map((r, i) => fit(`p${i}`, r, allRoles(50), 12)),
    ];
    expect(current(players)).toEqual({ complete: true, total: 250 });
  });
});

describe("rol uyumu", () => {
  /** Her ölçünün tam ortasında duran oyuncu. */
  const AVERAGE: Partial<PlayerMetrics> = {
    matches: 10,
    rounds: 200,
    aim: 50,
    decisions: 50,
    acs: { value: 212.5, matches: 10, rounds: 200 },
    kast: { value: 71, matches: 10, rounds: 200 },
    firstKill: rate(20, 200, 10),
    firstDeath: rate(20, 200, 10),
    openingDuel: rate(19, 40, 10),
    assistsPerRound: 0.275,
    clutch: rate(6, 20, 10),
    clutchExpected: 6,
  };
  const fitsOf = (fields: Partial<PlayerMetrics>, agents: (string | undefined)[] = []) =>
    playerFits(
      [playerMetrics("p1", "flex", fields)],
      agents.map((agent) => match({ playerStats: [playerStats("p1", { agent })] }))
    )[0];

  test("ortalama oyuncu her rolde 50 puan alır", () => {
    const { fits } = fitsOf(AVERAGE);
    for (const role of ROLES) expect(fits[role].score).toBeCloseTo(50, 6);
  });

  test("bilinmeyen ölçüler puan uydurmaz", () => {
    const { fits, best } = fitsOf({ matches: 10 });
    for (const role of ROLES) expect(fits[role]).toMatchObject({ score: null, strengths: [] });
    expect(best).toBeNull();
  });

  test("ağırlığın %60'ı bilinmiyorsa o rol için puan yok, Flex de hesaplanmaz", () => {
    // Initiator: asist 0,35 + karar 0,25 = 0,60 yeterli. Controller 0,45 ve Sentinel 0,25 değil.
    const { fits } = fitsOf({ matches: 10, assistsPerRound: 0.5, decisions: 50 });
    expect(fits.initiator.score).toBeCloseTo((100 * 0.35 + 50 * 0.25) / 0.6, 6);
    expect(fits.controller.score).toBeNull();
    expect(fits.sentinel.score).toBeNull();
    expect(fits.flex.score).toBeNull();
  });

  test("Flex dört rolün ortalamasıdır", () => {
    const { fits } = fitsOf({ ...AVERAGE, aim: 90, assistsPerRound: 0.1 });
    const core = [fits.duelist, fits.initiator, fits.controller, fits.sentinel];
    expect(fits.flex.score).toBeCloseTo(core.reduce((sum, f) => sum + f.score!, 0) / 4, 8);
  });

  test("15'ten az 1vX ile clutch puanı kullanılmaz", () => {
    const few = fitsOf({ ...AVERAGE, clutch: rate(14, 14, 10), clutchExpected: 4 });
    expect(few.fits.sentinel.score).toBeCloseTo(50, 6);
    const enough = fitsOf({ ...AVERAGE, clutch: rate(12, 20, 10), clutchExpected: 6 });
    expect(enough.fits.sentinel.score).toBeCloseTo(60, 6); // beklenenin 2 katı: 50 + 0,2 × 50
  });

  test("beklenen sayısı bilinmeyen clutch'lar uyumu şişirmez", () => {
    const average = { kastPct: 71, firstDeaths: 2, deaths: 15, tradedDeaths: 3 };
    const matches = [
      { clutchAttempts: 7, clutchWins: 2, clutchExpected: 2 },
      { clutchAttempts: 7, clutchWins: 2, clutchExpected: 2 },
      { clutchAttempts: 6, clutchWins: 2, clutchExpected: 2 },
      { clutchAttempts: 10, clutchWins: 5 }, // elle girildi, beklenen yok
    ].map((clutch) =>
      match({ roundsWon: 13, roundsLost: 7, playerStats: [playerStats("p1", { ...average, ...clutch })] })
    );
    const player = { id: "p1", name: "Doruk", role: "flex" as const, agentPool: [] };
    const team = { id: "t1", name: "Takım", kind: "own" as const, players: [player] };
    const [p] = playerFits(computePlayerMetrics(team, matches), matches);
    // Diğer ölçüler ortalamada, bilinen clutch'lar da tam beklenen kadar: 50 puan
    expect(p.fits.sentinel.score).toBeCloseTo(50, 6);
  });

  test("üçten az maçı olan oyuncu listeye girmez", () => {
    const players = [playerMetrics("p1", "flex", { matches: 2 }), playerMetrics("p2", "flex", { matches: 3 })];
    expect(playerFits(players, []).map(idOf)).toEqual(["p2"]);
  });

  test("deneyim, o rolün ajanlarıyla oynanan maç sayısıdır", () => {
    const { fits } = fitsOf(AVERAGE, ["Jett", "Raze", "KAY/O", undefined]);
    expect(fits.duelist.experience).toBe(2);
    expect(fits.initiator.experience).toBe(1);
    expect(fits.controller.experience).toBe(0);
    expect(fits.flex.experience).toBeNull();
    // Ajanı hiç girilmemiş oyuncunun deneyimi "sıfır" değil, bilinmiyordur
    expect(fitsOf(AVERAGE, [undefined, undefined]).fits.duelist.experience).toBeNull();
  });

  test("en iyi rol en yüksek puanlı olandır", () => {
    expect(fitsOf({ ...AVERAGE, firstKill: rate(36, 200, 10), aim: 95 }).best).toBe("duelist");
    expect(fitsOf({ ...AVERAGE, assistsPerRound: 0.5 }).best).toBe("initiator");
  });
});
