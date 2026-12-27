import { describe, expect, test } from "vitest";
import { PLAYER_TYPICAL, ROLE_TYPICAL, TEAM_BENCHMARKS, type RateKey } from "@/lib/analysis/benchmarks";
import { playerFindings, sideGap, teamFindings, weeklyFocus, type Finding } from "@/lib/analysis/findings";
import type { PlayerMetrics } from "@/lib/analysis/player-metrics";
import { strongSignals, weakSignals } from "@/lib/analysis/signals";
import { rate } from "@/lib/analysis/stats";
import { computeTeamMetrics } from "@/lib/analysis/team-metrics";
import { ROLES, type Role } from "@/lib/domain/types";
import { averageRates, mapMetrics, playerMetrics, siteSpread, teamMetrics } from "./helpers/metrics";
import { seeded } from "./helpers/random";
import { averageSeason } from "./helpers/season";

const ids = (findings: readonly Finding[]) => findings.map((f) => f.id);
const DIAGNOSED = (Object.keys(TEAM_BENCHMARKS) as RateKey[]).filter(
  (k) => k !== "round" && k !== "eco"
);

describe("takım bulguları", () => {
  test("tam ortalama takımda bulgu çıkmaz", () => {
    const metrics = teamMetrics(averageRates(200), [
      mapMetrics("Bind", {
        round: rate(60, 120, 6),
        attack: rate(30, 60, 6),
        defense: rate(30, 60, 6),
        sites: siteSpread({ A: 18, B: 18 }, 2),
      }),
      mapMetrics("Haven", {
        round: rate(60, 120, 6),
        attack: rate(30, 60, 6),
        defense: rate(30, 60, 6),
        sites: siteSpread({ A: 12, B: 12, C: 12 }, 3),
      }),
    ]);
    expect(teamFindings(metrics)).toEqual([]);
    expect(strongSignals(metrics)).toEqual([]);
  });

  test("16 pistolün 7'sini kazanmak zayıflık sayılmaz", () => {
    expect(teamFindings(teamMetrics({ pistol: rate(7, 16, 8) }))).toEqual([]);
  });

  test("20 pistolün 3'ünü kazanmak kesin bir zayıflıktır", () => {
    // P(Bin(21, ½) > 3) = 1 - 1562 / 2^21 = 0,9993
    const [f, ...rest] = teamFindings(teamMetrics({ pistol: rate(3, 20, 10) }));
    expect(rest).toEqual([]);
    expect(f).toMatchObject({ id: "team-pistol", certainty: "yüksek", value: "%15" });
  });

  test.each(DIAGNOSED)("%s ortalamanın yarısındaysa tek başına bulunur", (key) => {
    const bad = rate(Math.round(TEAM_BENCHMARKS[key].typical * 100), 200, 10);
    const findings = teamFindings(teamMetrics({ [key]: bad }));
    expect(ids(findings)).toEqual([`team-${key}`]);
    expect(findings[0].steps.length).toBeGreaterThan(0);
  });

  test("genel round oranı ve eco tek başına zayıflık diye yazılmaz", () => {
    const metrics = teamMetrics({ round: rate(40, 200, 10), eco: rate(0, 60, 10) });
    expect(teamFindings(metrics)).toEqual([]);
  });

  test("3 maçtan ve 8 örnekten azında bulgu yok", () => {
    expect(teamFindings(teamMetrics({ pistol: rate(0, 7, 4) }))).toEqual([]);
    expect(teamFindings(teamMetrics({ pistol: rate(0, 8, 2) }))).toEqual([]);
    expect(ids(teamFindings(teamMetrics({ pistol: rate(0, 8, 4) })))).toEqual(["team-pistol"]);
  });

  test("5 puandan küçük fark, kesin de olsa yazılmaz", () => {
    expect(teamFindings(teamMetrics({ attack: rate(4_600, 10_000, 500) }))).toEqual([]);
  });

  test("iki taraf da zayıfsa yalnızca daha çok kaybettiren gösterilir", () => {
    const metrics = teamMetrics({ attack: rate(35, 100, 10), defense: rate(25, 100, 10) });
    expect(ids(teamFindings(metrics))).toEqual(["team-defense"]);
  });

  test("rakibin ekonomisi biliniyorsa full buy ikinci kez yazılmaz", () => {
    const bad = rate(25, 100, 10);
    expect(ids(teamFindings(teamMetrics({ full: bad, evenBuy: bad })))).toEqual(["team-evenBuy"]);
    expect(ids(teamFindings(teamMetrics({ full: bad })))).toEqual(["team-full"]);
  });

  test("bulgular etkisi büyük olandan başlar", () => {
    const metrics = teamMetrics({
      pistol: rate(4, 20, 10), // maç başına yaklaşık 0,27 round
      attack: rate(30, 100, 10), // maç başına yaklaşık 1,33 round
    });
    expect(ids(teamFindings(metrics))).toEqual(["team-attack", "team-pistol"]);
  });
});

describe("maç başına round", () => {
  const roundsPerMatch = (key: RateKey, num: number, den: number, matches: number) =>
    weakSignals(teamMetrics({ [key]: rate(num, den, matches) }))[0].roundsPerMatch;

  test("savunma 30/100, 10 maç", () => {
    // Tahmin (30 + 25) / 150 = 0,3667; (0,5 - 0,3667) × 100 / 10
    expect(roundsPerMatch("defense", 30, 100, 10)).toBeCloseTo(4 / 3, 10);
  });

  test("pistol 2/20, 10 maç: ardından gelen round da eklenir", () => {
    // Tahmin 27/70; fark 0,1143 × 20 = 2,2857 pistol; her biri 1 + (0,8 - 0,2) = 1,6 round
    expect(roundsPerMatch("pistol", 2, 20, 10)).toBeCloseTo(((0.5 - 27 / 70) * 20 * 1.6) / 10, 10);
  });

  test("takas 10/100, 5 maç: bir ölüm 0,19 round eder", () => {
    // Tahmin (10 + 10) / 150; fark 1/15 × 100 = 6,667 ölüm; 5v5 %50'den 4v5 %31'e
    expect(roundsPerMatch("trade", 10, 100, 5)).toBeCloseTo(((100 / 15) * 0.19) / 5, 10);
  });

  test("ilk kill 30/100, 10 maç: iki yönlü fark 0,38 round", () => {
    // Tahmin 55/150; fark 0,1333 × 100 = 13,33 round; %69 ile %31 arasındaki fark
    expect(roundsPerMatch("openingRate", 30, 100, 10)).toBeCloseTo(((40 / 3) * 0.38) / 10, 10);
  });

  test("güçlü yönde de aynı büyüklük çıkar", () => {
    const [s] = strongSignals(teamMetrics({ defense: rate(70, 100, 10) }));
    expect(s).toMatchObject({ key: "defense", certainty: "yüksek" });
    expect(s.roundsPerMatch).toBeCloseTo(4 / 3, 10);
  });
});

describe("harita bulguları", () => {
  const mapFindings = (...maps: ReturnType<typeof mapMetrics>[]) => teamFindings(teamMetrics({}, maps));

  test("iki tarafı da kazanan takımın zayıf tarafı yoktur", () => {
    const m = mapMetrics("Bind", { attack: rate(33, 60, 5), defense: rate(51, 60, 5) });
    expect(sideGap(m)).toMatchObject({ side: "attack", low: false });
    expect(mapFindings(m)).toEqual([]);
  });

  test("diğer taraftan belirgin geride ve %50'nin altındaki taraf zayıftır", () => {
    const m = mapMetrics("Bind", { matches: 4, attack: rate(12, 40, 4), defense: rate(24, 40, 4) });
    expect(sideGap(m)).toMatchObject({ side: "attack", weak: { num: 12 }, strong: { num: 24 } });
    const [f] = mapFindings(m);
    // Tahmin (12 + 20) / 80 = 0,4; (0,5 - 0,4) × 40 / 4 maç
    expect(f).toMatchObject({ id: "map-side-Bind", certainty: "orta", target: "savunma %60" });
    expect(f.roundsPerMatch).toBeCloseTo(1, 10);
  });

  test("taraf bilgisi olmayan maçlar kaybı küçültmez", () => {
    // 4 maçın yalnızca 2'sinde taraf bilgisi var: 0,1 × 40 / 2 = 2 round
    const m = mapMetrics("Bind", { matches: 4, attack: rate(12, 40, 2), defense: rate(24, 40, 2) });
    expect(mapFindings(m)[0].roundsPerMatch).toBeCloseTo(2, 10);
  });

  test("tarafta 20 round'dan az varsa karar verilmez", () => {
    const m = mapMetrics("Bind", { attack: rate(1, 19, 2), defense: rate(15, 20, 2) });
    expect(sideGap(m)).toBeNull();
  });

  test("kaybedilen harita en az iki maç ister", () => {
    const [f] = mapFindings(mapMetrics("Haven", { round: rate(20, 60, 3) }));
    expect(f).toMatchObject({ id: "map-round-Haven", sample: "20/60 round, 3 maç" });
    // Tahmin (20 + 20) / 100 = 0,4; 0,1 × 60 / 3 maç
    expect(f.roundsPerMatch).toBeCloseTo(2, 10);
    expect(mapFindings(mapMetrics("Haven", { matches: 1, round: rate(3, 16, 1) }))).toEqual([]);
  });

  test("spike hep aynı bölgeye gidiyorsa bulunur", () => {
    // P(p > 0,65 | 18/20) = 1 - P(Bin(21; 0,65) ≥ 19) = 0,991
    const [f] = mapFindings(mapMetrics("Sunset", { matches: 5, sites: siteSpread({ A: 18, B: 2 }, 2) }));
    expect(f).toMatchObject({ id: "map-sites-Sunset", certainty: "yüksek", value: "%90" });
    expect(f.title).toContain("A bölgesine");
    // Aynı oran 10 plant'te şansla açıklanabilir: P(p > 0,65 | 9/10) = 0,939
    expect(mapFindings(mapMetrics("Sunset", { sites: siteSpread({ A: 9, B: 1 }, 2) }))).toEqual([]);
  });

  test.each([
    ["iki bölgede 6-4", siteSpread({ A: 6, B: 4 }, 2)],
    ["üç bölgede eşit", siteSpread({ A: 10, B: 10, C: 10 }, 3)],
    ["yalnızca 7 plant", siteSpread({ A: 7 }, 2)],
  ])("%s tahmin edilebilir sayılmaz", (_name, sites) => {
    expect(mapFindings(mapMetrics("Sunset", { sites }))).toEqual([]);
  });
});

describe("yanlış alarm", () => {
  test("ortalama takımların raporu bulguyla dolmaz", () => {
    const random = seeded(42);
    const reports = 300;
    const all = Array.from({ length: reports }, () =>
      teamFindings(computeTeamMetrics(averageSeason(random, 10)))
    );
    const share = (keep: (f: Finding) => boolean) => all.filter((r) => r.some(keep)).length / reports;
    // 1500 raporda ölçülen: rapor başına 0,8 bulgu; raporların %17'sinde "erken işaret" üstü bulgu.
    // Çoklu denetim düzeltmesi olmadan rapor başına 2,1 bulgu çıkıyordu.
    expect(all.flat().length / reports).toBeLessThan(1.1);
    expect(share((f) => f.certainty !== "düşük")).toBeLessThan(0.25);
    expect(share((f) => f.certainty === "yüksek")).toBeLessThan(0.1);
  });
});

describe("oyuncu bulguları", () => {
  const found = (role: Role, fields: Partial<PlayerMetrics>) =>
    playerFindings([playerMetrics("p1", role, fields)]);

  test.each(ROLES)("rolünün ortalamasındaki %s için bulgu çıkmaz", (role) => {
    const { firstKill, firstDeath } = ROLE_TYPICAL[role];
    const findings = found(role, {
      matches: 10,
      rounds: 200,
      firstKill: rate(firstKill * 200, 200, 10),
      firstDeath: rate(firstDeath * 200, 200, 10),
      openingDuel: rate(20, 40, 10),
      kast: { value: PLAYER_TYPICAL.kast, matches: 10, rounds: 200 },
      tradedDeath: rate(PLAYER_TYPICAL.traded * 150, 150, 10),
      aim: 50,
      decisions: 50,
    });
    expect(findings).toEqual([]);
  });

  test("hiçbir ayrıntısı bilinmeyen oyuncu için bulgu çıkmaz", () => {
    expect(found("duelist", {})).toEqual([]);
  });

  test("çok ilk ölen Sentinel bulunur", () => {
    const [f] = found("sentinel", { firstDeath: rate(20, 100, 5) });
    expect(f).toMatchObject({ id: "player-first-death-p1", playerId: "p1", certainty: "yüksek" });
    // Tahmin (20 + 0,093 × 50) / 150 = 0,16433; (0,16433 - 0,093) × 100 × 0,19 / 5 maç
    expect(f.roundsPerMatch).toBeCloseTo(0.271067, 5);
  });

  test("aynı ilk ölüm oranı Duelist için normaldir", () => {
    const firstDeath = rate(14, 100, 5);
    expect(found("duelist", { firstDeath })).toEqual([]);
    expect(ids(found("initiator", { firstDeath }))).toEqual(["player-first-death-p1"]);
  });

  test("80 round'dan az oynayan için ilk ölüm bulgusu yok", () => {
    expect(found("sentinel", { firstDeath: rate(30, 79, 4) })).toEqual([]);
  });

  test("alan açmama yalnızca Duelist'ten beklenir", () => {
    const firstKill = rate(5, 100, 5);
    expect(ids(found("duelist", { firstKill }))).toEqual(["player-first-kill-p1"]);
    expect(found("sentinel", { firstKill })).toEqual([]);
  });

  test("açılış düellosu 5/20: her kayıp iki yönlü 0,38 round", () => {
    const [f] = found("flex", { openingDuel: rate(5, 20, 4) });
    // Kanıt 3/13'e iner: P(Bin(14, ½) > 3) = 0,971. 4 maç "yüksek" için az.
    expect(f).toMatchObject({ id: "player-duel-p1", certainty: "orta" });
    // Tahmin (5 + 25) / 70 = 0,4286; 0,0714 × 20 × 0,38 / 4 maç
    expect(f.roundsPerMatch).toBeCloseTo(0.135714, 5);
    expect(found("flex", { openingDuel: rate(3, 15, 4) })).toEqual([]);
  });

  test("düşük KAST ve karşılıksız ölümler", () => {
    const [kast] = found("flex", { kast: { value: 60, matches: 10, rounds: 200 } });
    expect(kast.id).toBe("player-kast-p1");
    // Tahmin (120 + 35,5) / 250 = 0,622
    expect(kast.roundsPerMatch).toBeCloseTo(((0.71 - 0.622) * 200 * 0.19) / 10, 6);
    const [traded] = found("flex", { tradedDeath: rate(5, 60, 5) });
    expect(traded.id).toBe("player-traded-p1");
    // Tahmin (5 + 9,75) / 110
    expect(traded.roundsPerMatch).toBeCloseTo(((0.195 - 14.75 / 110) * 60 * 0.19) / 5, 6);
  });

});

describe("haftanın odağı", () => {
  const finding = (id: string, topic: string, score: number): Finding => ({
    id,
    topic,
    score,
    title: id,
    value: "",
    target: "",
    sample: "",
    why: "",
    steps: [],
    certainty: "orta",
    roundsPerMatch: score,
  });

  test("en yüksek puandan başlar, aynı konu iki kez gelmez", () => {
    const list = [
      finding("bind-1", "Bind", 5),
      finding("pistol", "Pistol", 9),
      finding("bind-2", "Bind", 7),
      finding("doruk-1", "Doruk", 3),
      finding("doruk-2", "Doruk", 4),
      finding("takas", "Takas", 1),
    ];
    const before = ids(list);
    expect(ids(weeklyFocus(list))).toEqual(["pistol", "bind-2", "doruk-2"]);
    expect(ids(weeklyFocus(list, 10))).toEqual(["pistol", "bind-2", "doruk-2", "takas"]);
    expect(ids(list)).toEqual(before); // girdi sırası bozulmaz
  });

  test("gerçek raporlarda da konular tekildir", () => {
    const random = seeded(7);
    for (let i = 0; i < 40; i++) {
      const focus = weeklyFocus(teamFindings(computeTeamMetrics(averageSeason(random, 6))));
      expect(new Set(focus.map((f) => f.topic)).size).toBe(focus.length);
      expect(focus.length).toBeLessThanOrEqual(3);
    }
  });

  test("bulgu yoksa odak da yok", () => {
    expect(weeklyFocus([])).toEqual([]);
  });
});
