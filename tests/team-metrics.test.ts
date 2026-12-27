import { describe, expect, test } from "vitest";
import { computePlayerMetrics } from "@/lib/analysis/player-metrics";
import { computeTeamMetrics, computeTrend } from "@/lib/analysis/team-metrics";
import type { Match, PlayerMatchStats, Role, Team } from "@/lib/domain/types";
import { match, playerStats, round } from "./helpers/match";

describe("oranlar", () => {
  test("round dökümü ile elle girilen özet birlikte toplanır", () => {
    const { rates } = computeTeamMetrics([
      match({ rounds: [round(1, { won: true, side: "attack" }), round(2, { side: "attack" })] }),
      match({ roundsWon: 13, roundsLost: 5, roundSummary: { attackWon: 6, attackPlayed: 10 } }),
      match({ roundsWon: 3, roundsLost: 13 }), // saldırı bilgisi yok
    ]);
    expect(rates.attack).toEqual({ value: 7 / 12, num: 7, den: 12, matches: 2 });
    expect(rates.round).toEqual({ value: 17 / 36, num: 17, den: 36, matches: 3 });
  });

  test("hiç veri yoksa oran 0 değil null olur", () => {
    const { rates } = computeTeamMetrics([match({ roundsWon: 13, roundsLost: 5 })]);
    const unknown = Object.entries(rates).filter(([key]) => key !== "round");
    expect(unknown).toHaveLength(15);
    for (const [, r] of unknown) expect(r).toEqual({ value: null, num: 0, den: 0, matches: 0 });
  });

  test("ilk kill payı yalnızca bilinen roundlardan hesaplanır", () => {
    const { rates } = computeTeamMetrics([
      match({
        rounds: [
          round(1, { won: true, firstKillByUs: true }),
          round(2, { won: false, firstKillByUs: true }),
          round(3, { won: false, firstKillByUs: false }),
          round(4, { won: true }),
        ],
      }),
    ]);
    expect(rates.openingRate).toMatchObject({ num: 2, den: 3 });
    expect(rates.openingWon).toMatchObject({ num: 1, den: 2 });
    expect(rates.openingLost).toMatchObject({ num: 0, den: 1 });
  });

  test("takas oranına yalnızca verisi olan oyuncuların ölümleri girer", () => {
    const { rates } = computeTeamMetrics([
      match({
        roundsWon: 13,
        roundsLost: 5,
        playerStats: [
          playerStats("p1", { deaths: 10, tradedDeaths: 3 }),
          playerStats("p2", { deaths: 15, tradedDeaths: 0 }),
          playerStats("p3", { deaths: 20 }), // bilinmiyor
        ],
      }),
    ]);
    expect(rates.trade).toEqual({ value: 3 / 25, num: 3, den: 25, matches: 1 });
  });

  test("galibiyet, mağlubiyet ve beraberlik sayıları", () => {
    const m = computeTeamMetrics([
      match({ roundsWon: 13, roundsLost: 5 }),
      match({ roundsWon: 12, roundsLost: 12 }),
      match({ roundsWon: 5, roundsLost: 13 }),
      match({ roundsWon: 7, roundsLost: 4, result: "loss" }), // önde iken teslim
    ]);
    expect(m).toMatchObject({ matches: 4, wins: 1, draws: 1, losses: 2 });
  });

  test("form eskiden yeniye sıralanır", () => {
    const matches = [match({ id: "yeni" }), match({ id: "orta" }), match({ id: "eski" })];
    expect(computeTeamMetrics(matches).form.map((f) => f.id)).toEqual(["eski", "orta", "yeni"]);
  });

  test("maç yoksa hata vermez", () => {
    const m = computeTeamMetrics([]);
    expect(m).toMatchObject({ matches: 0, maps: [], form: [] });
  });
});

describe("haritalar", () => {
  const plants = (map: string, sites: string[]) =>
    match({
      map,
      rounds: sites.map((site, i) => round(i + 1, { side: "attack", site, plantedBy: "us" })),
    });

  test("çok oynanan üstte, eşitlikte ada göre", () => {
    const maps = ["Sunset", "Bind", "Haven", "Haven"].map((map) =>
      match({ map, roundsWon: 13, roundsLost: 7 })
    );
    const m = computeTeamMetrics(maps).maps;
    expect(m.map((x) => x.map)).toEqual(["Haven", "Bind", "Sunset"]);
    expect(m[0]).toMatchObject({ matches: 2, wins: 2, round: { num: 26, den: 40, matches: 2 } });
  });

  test("bölgeler maçlar boyunca toplanır, en çok kullanılan başta", () => {
    const [haven] = computeTeamMetrics([
      plants("Haven", ["C", "A"]),
      plants("Haven", ["C", "C"]),
    ]).maps;
    expect(haven.sites).toEqual({
      counts: [
        { site: "C", count: 3 },
        { site: "A", count: 1 },
      ],
      total: 4,
      top: "C",
      topShare: 0.75,
      sites: 3, // B'ye hiç gidilmese de Haven üç bölgelidir
    });
  });

  test.each([
    ["Bind", ["A", "B"], 2],
    ["Lotus", ["A"], 3],
    ["Yeni Harita", ["A"], 2],
    ["Yeni Harita", ["A", "B", "C"], 3],
  ])("%s üzerinde %j: %i bölge", (map, sites, expected) => {
    expect(computeTeamMetrics([plants(map, sites)]).maps[0].sites?.sites).toBe(expected);
  });

  test("hiç plant yoksa bölge dağılımı yok", () => {
    const m = match({ rounds: [round(1, { side: "attack" })] });
    expect(computeTeamMetrics([m]).maps[0].sites).toBeNull();
  });
});

describe("eğilim", () => {
  /** Yeniden eskiye `n` maç; ilk `wonRecently` tanesi 13-7 kazanıldı. */
  const history = (n: number, wonRecently: number) =>
    Array.from({ length: n }, (_, i) =>
      i < wonRecently
        ? match({ roundsWon: 13, roundsLost: 7 })
        : match({ roundsWon: 7, roundsLost: 13 })
    );

  test.each([
    [5, null],
    [6, 3],
    [7, 3],
    [16, 8],
    [30, 8],
  ])("%i maçta dilim boyu %s", (n, size) => {
    expect(computeTrend(history(n, 0))?.size ?? null).toBe(size);
  });

  test("son dilim yeni, önceki dilim eski maçlardır", () => {
    const trend = computeTrend(history(7, 3))!;
    // Yalnızca round verisi var; bilinmeyen oranlar satır olmaz
    expect(trend.rows.map((r) => r.key)).toEqual(["round"]);
    expect(trend.rows[0].recent).toMatchObject({ num: 39, den: 60, matches: 3 });
    expect(trend.rows[0].previous).toMatchObject({ num: 21, den: 60, matches: 3 });
  });
});

describe("oyuncu metrikleri", () => {
  const team = (role: Role = "flex"): Team => ({
    id: "t1",
    name: "Takım",
    kind: "own",
    players: [{ id: "p1", name: "Doruk", role, agentPool: [] }],
  });
  const metricsOf = (matches: Match[]) => computePlayerMetrics(team(), matches)[0];
  const game = (rounds: number, stats: Partial<PlayerMatchStats>) =>
    match({ roundsWon: rounds, roundsLost: 0, playerStats: [playerStats("p1", stats)] });

  test("ortalamalar round sayısıyla ağırlıklıdır, bilinmeyen maç atlanır", () => {
    const m = metricsOf([game(10, { acs: 300 }), game(30, { acs: 200 }), game(20, {})]);
    expect(m.acs).toEqual({ value: 225, matches: 2, rounds: 40 }); // (3000 + 6000) / 40
    expect(m).toMatchObject({ matches: 3, rounds: 60 });
    expect(m.adr.value).toBeNull();
  });

  test("teslim olunan roundlar oyuncunun roundu sayılmaz", () => {
    const m = metricsOf([
      match({
        rounds: [round(1, { won: true }), round(2, { won: true, winMethod: "surrender" })],
        playerStats: [playerStats("p1", { firstKills: 1 })],
      }),
    ]);
    expect(m.rounds).toBe(1);
    expect(m.firstKill).toMatchObject({ num: 1, den: 1 });
  });

  test("hiç ölmeyen oyuncunun K/D'si yoktur", () => {
    expect(metricsOf([game(20, { kills: 12 })]).kd).toBeNull();
    expect(metricsOf([game(20, { kills: 12, deaths: 8 })]).kd).toBe(1.5);
  });

  test("açılış düellosu için iki sayı da bilinmelidir", () => {
    const m = metricsOf([
      game(20, { firstKills: 3, firstDeaths: 1 }),
      game(20, { firstKills: 5 }),
      game(20, { firstDeaths: 5 }),
    ]);
    expect(m.openingDuel).toEqual({ value: 0.75, num: 3, den: 4, matches: 1 });
    expect(m.firstKill).toMatchObject({ num: 8, den: 40, matches: 2 });
  });

  test("1000 kredi başına hasar ve maç başına çoklu kill", () => {
    const m = metricsOf([
      game(20, { adr: 150, creditsSpent: 60_000, multikills: { k3: 2, k4: 1, k5: 0 } }),
      game(20, { adr: 100, multikills: { k3: 0, k4: 0, k5: 0 } }),
    ]);
    expect(m.damagePer1000).toBeCloseTo(50, 10); // 3000 hasar / 60.000 kredi
    expect(m.multikillsPerMatch).toMatchObject({ value: 1.5, matches: 2 });
  });

  test("ortalama oyuncu nişan ve kararda 50 puan alır", () => {
    // HS %23, ADR 140; KAST %71, round başına 0,10 ilk ölüm, %20 takas
    const m = metricsOf([
      game(20, { hsPct: 23, adr: 140, kastPct: 71, firstDeaths: 2, deaths: 15, tradedDeaths: 3 }),
    ]);
    expect(m.aim).toBeCloseTo(50, 6);
    expect(m.decisions).toBeCloseTo(50, 6);
  });

  test("oynamamış oyuncuda hiçbir puan uydurulmaz", () => {
    const m = metricsOf([]);
    expect(m).toMatchObject({ matches: 0, rounds: 0, kd: null, aim: null, decisions: null });
    expect(m.profile.map((a) => a.value)).toEqual([null, null, null, null, null]);
  });
});

describe("nişan ve karar dengesi", () => {
  const imbalance = (fields: Partial<PlayerMatchStats>, matches = 10) => {
    const player = { id: "p1", name: "Doruk", role: "flex" as Role, agentPool: [] };
    const team: Team = { id: "t1", name: "Takım", kind: "own", players: [player] };
    const list = Array.from({ length: matches }, () =>
      match({
        roundsWon: 13,
        roundsLost: 7,
        // Ortalama oyuncu: iki puan da 50 civarı
        playerStats: [
          playerStats("p1", { deaths: 15, hsPct: 23, adr: 140, kastPct: 71, firstDeaths: 2, tradedDeaths: 3, ...fields }),
        ],
      })
    );
    return computePlayerMetrics(team, list)[0].imbalance;
  };

  test("ortalama oyuncuda fark yoktur", () => expect(imbalance({})).toBeNull());
  test("geride kalan taraf söylenir", () => {
    expect(imbalance({ hsPct: 36, adr: 175 })).toBe("decisions");
    expect(imbalance({ hsPct: 10, adr: 105 })).toBe("aim");
  });
  test("eksik ölçüyle ya da az roundla karar verilmez", () => {
    expect(imbalance({ hsPct: 10, adr: undefined })).toBeNull();
    expect(imbalance({ hsPct: 10, adr: 105 }, 7)).toBeNull();
  });
});
