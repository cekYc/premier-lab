import { describe, expect, test } from "vitest";
import { TEAM_BENCHMARKS, type RateKey } from "@/lib/analysis/benchmarks";
import { gamePlan, mapAdvice, threats } from "@/lib/analysis/scouting";
import { rate } from "@/lib/analysis/stats";
import { averageRates, mapMetrics, siteSpread, teamMetrics } from "./helpers/metrics";

/** Haritalarda yalnızca round oranı bilinen takım: { Bind: [20, 60] }. */
const teamOn = (maps: Record<string, [won: number, played: number]>) =>
  teamMetrics(
    {},
    Object.entries(maps).map(([map, [won, played]]) =>
      mapMetrics(map, { round: rate(won, played, 3) })
    )
  );

describe("harita önerisi", () => {
  test("yalnızca bizim verimiz varken: 20/60 yasaklanır", () => {
    // Biz (20+20)/100 = 0,40; rakip bilinmiyor 0,50. z = 0,1 / 0,0921 = 1,086 → 0,861
    const [advice] = mapAdvice(teamOn({ Bind: [20, 60] }), teamOn({}), ["Bind"]);
    expect(advice).toMatchObject({ map: "Bind", verdict: "ban", certainty: "düşük", theirs: null });
    expect(advice.edge).toBeCloseTo(-0.1, 10);
    expect(advice.reason).toBe(
      "Takımınız 3 maçta roundların %33 kadarını aldı; rakibin bu haritada kayıtlı maçı yok."
    );
  });

  test("yalnızca rakibin verisi varken: 40/60 alan rakibe karşı yasaklanır", () => {
    const [advice] = mapAdvice(teamOn({}), teamOn({ Bind: [40, 60] }), ["Bind"]);
    expect(advice).toMatchObject({ verdict: "ban", ours: null });
    expect(advice.edge).toBeCloseTo(-0.1, 10);
    expect(advice.reason).toBe(
      "Takımınızın bu haritada kayıtlı maçı yok; rakip 3 maçta roundların %67 kadarını aldı."
    );
  });

  test("iki taraftan kanıt üst üste binince güven yükselir", () => {
    // 0,60 - 0,40 = 0,20; z = 0,2 / 0,0689 = 2,90
    const [advice] = mapAdvice(teamOn({ Bind: [40, 60] }), teamOn({ Bind: [20, 60] }), ["Bind"]);
    expect(advice).toMatchObject({ verdict: "keep", certainty: "orta" });
    expect(advice.edge).toBeCloseTo(0.2, 10);
  });

  test("tek iyi maç haritayı 'iyi' yapmaz", () => {
    // (13+20)/60 = 0,55; z = 0,05 / 0,1008 = 0,50 → 0,69
    const [advice] = mapAdvice(teamOn({ Bind: [13, 20] }), teamOn({}), ["Bind"]);
    expect(advice).toMatchObject({ verdict: "neutral", certainty: null });
  });

  test("hiç veri yoksa tarafsız kalır ve nedenini söyler", () => {
    const [advice] = mapAdvice(teamOn({}), teamOn({}), ["Bind"]);
    expect(advice).toMatchObject({ verdict: "neutral", edge: 0, certainty: null });
    expect(advice.reason).toBe("İki takımın da bu haritada kayıtlı maçı yok.");
  });

  test("önce yasaklar, her grupta en net karar başta", () => {
    const us = teamOn({
      Abyss: [40, 60],
      Bind: [20, 60],
      Haven: [30, 60],
      Lotus: [6, 60],
      Sunset: [54, 60],
    });
    const list = mapAdvice(us, teamOn({}), ["Abyss", "Bind", "Haven", "Lotus", "Sunset"]);
    expect(list.map((a) => [a.map, a.verdict])).toEqual([
      ["Lotus", "ban"],
      ["Bind", "ban"],
      ["Sunset", "keep"],
      ["Abyss", "keep"],
      ["Haven", "neutral"],
    ]);
  });

  test("yalnızca havuzdaki haritalar önerilir, havuz sırası bozulmaz", () => {
    const pool = ["Haven", "Bind"];
    const list = mapAdvice(teamOn({ Icebox: [5, 60] }), teamOn({ Pearl: [55, 60] }), pool);
    expect(list.map((a) => a.map).sort()).toEqual(["Bind", "Haven"]);
    expect(pool).toEqual(["Haven", "Bind"]);
  });
});

describe("oyun planı", () => {
  test("ortalama rakipte plan da tehdit de uydurulmaz", () => {
    const them = teamMetrics(averageRates(200));
    expect(gamePlan(them)).toEqual([]);
    expect(threats(them)).toEqual([]);
  });

  const planned = (Object.keys(TEAM_BENCHMARKS) as RateKey[]).filter(
    (k) => !["round", "eco", "force"].includes(k)
  );
  test.each(planned)("rakibin zayıf %s oranı plana girer", (key) => {
    const bad = rate(Math.round(TEAM_BENCHMARKS[key].typical * 100), 200, 10);
    expect(gamePlan(teamMetrics({ [key]: bad })).map((f) => f.id)).toEqual([`plan-${key}`]);
  });

  test("haritadaki zayıf taraf ve bölge alışkanlığı", () => {
    const them = teamMetrics({}, [
      mapMetrics("Haven", {
        attack: rate(24, 40, 4),
        defense: rate(12, 40, 4),
        sites: siteSpread({ C: 18, A: 1, B: 1 }, 3),
      }),
    ]);
    const plan = gamePlan(them);
    expect(plan.map((f) => f.id).sort()).toEqual(["plan-side-Haven", "plan-sites-Haven"]);
    expect(plan.find((f) => f.id === "plan-side-Haven")?.title).toBe("Haven: savunmaları zayıf");
    expect(plan.find((f) => f.id === "plan-sites-Haven")?.title).toContain("C bölgesine");
  });

  test("plan etkisi büyük olandan başlar", () => {
    const them = teamMetrics({ trade: rate(10, 100, 10), defense: rate(30, 100, 10) });
    const scores = gamePlan(them).map((f) => f.score);
    expect(gamePlan(them)[0].id).toBe("plan-defense");
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  test("en fazla dört tehdit gösterilir", () => {
    const good = rate(90, 100, 10);
    const them = teamMetrics({
      attack: good,
      defense: good,
      pistol: good,
      evenBuy: good,
      retake: good,
      openingRate: good,
    });
    const list = threats(them);
    expect(list).toHaveLength(4);
    expect(list.every((s) => s.certainty === "yüksek")).toBe(true);
  });
});
