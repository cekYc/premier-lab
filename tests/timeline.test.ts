import { describe, expect, test } from "vitest";
import { CLUTCH_ODDS } from "@/lib/analysis/benchmarks";
import { openingKill } from "@/lib/analysis/timeline";
import {
  deaths,
  kill,
  PLAYERS,
  spikeDeath,
  statsOf,
  statsOfRounds,
  suicide,
  TEAM_OF,
} from "./helpers/timeline";

const NO_MULTIKILL = { k3: 0, k4: 0, k5: 0 };

describe("ilk kill", () => {
  test("zamana göre ilk düşman kill'i sayılır, liste sırası önemsizdir", () => {
    const s = statsOf([kill(9_000, "b1", "a1"), kill(4_000, "a2", "b2")]);
    expect(s("a2").firstKills).toBe(1);
    expect(s("b2").firstDeaths).toBe(1);
    expect(s("b1").firstKills).toBe(0);
    expect(s("a1").firstDeaths).toBe(0);
  });

  test.each([
    ["kendi kendine ölüm", suicide(1_000, "a1")],
    ["spike ölümü", spikeDeath(1_000, "a1")],
    ["takım arkadaşını vurma", kill(1_000, "a2", "a1")],
  ])("%s ilk kill sayılmaz", (_name, first) => {
    const kills = [first, kill(20_000, "b3", "a4")];
    expect(openingKill(kills, TEAM_OF)).toMatchObject({ killer: "b3", victim: "a4" });
    const s = statsOf(kills);
    expect(s("a1").firstDeaths).toBe(0);
    expect(s("a2").firstKills).toBe(0);
    expect(s("a4").firstDeaths).toBe(1);
  });

  test("düşman kill'i yoksa açılış da yoktur", () => {
    expect(openingKill([], TEAM_OF)).toBeNull();
    expect(openingKill([suicide(1_000, "a1"), kill(2_000, "b1", "b2")], TEAM_OF)).toBeNull();
  });
});

describe("takas", () => {
  test.each([
    [0, 1],
    [4_999, 1],
    [5_000, 1],
    [5_001, 0],
  ])("katil %i ms sonra ölürse takas: %i", (delay, expected) => {
    const s = statsOf([kill(10_000, "b1", "a1"), kill(10_000 + delay, "a2", "b1")]);
    expect(s("a1").tradedDeaths).toBe(expected);
    expect(s("a2").tradeKills).toBe(expected);
  });

  test("tek kill iki ölümün karşılığını alırsa: 1 takas kill'i, 2 takas edilen ölüm", () => {
    const s = statsOf([
      kill(10_000, "b1", "a1"),
      kill(11_000, "b1", "a2"),
      kill(12_000, "a3", "b1"),
    ]);
    expect(s("a3").tradeKills).toBe(1);
    expect(s("a1").tradedDeaths).toBe(1);
    expect(s("a2").tradedDeaths).toBe(1);
  });

  test("öldükten sonra gelen kendi kill'i takas değildir", () => {
    // a1 öldü, yere bıraktığı molly katili öldürdü
    const s = statsOf([kill(10_000, "b1", "a1"), kill(12_000, "a1", "b1")]);
    expect(s("a1").tradedDeaths).toBe(0);
    expect(s("a1").tradeKills).toBe(0);
  });

  test("başka bir rakibi öldürmek takas değildir", () => {
    const s = statsOf([kill(10_000, "b1", "a1"), kill(11_000, "a2", "b2")]);
    expect(s("a1").tradedDeaths).toBe(0);
    expect(s("a2").tradeKills).toBe(0);
  });

  test.each([
    ["kendi kendine ölürse", suicide(11_000, "b1")],
    ["kendi arkadaşınca vurulursa", kill(11_000, "b2", "b1")],
    ["spike'la ölürse", spikeDeath(11_000, "b1")],
  ])("katil %s takas yoktur", (_name, answer) => {
    const s = statsOf([kill(10_000, "b1", "a1"), answer]);
    expect(s("a1").tradedDeaths).toBe(0);
    for (const p of PLAYERS) expect(s(p.id).tradeKills).toBe(0);
  });

  test("takım arkadaşının vurduğu oyuncunun ölümü takas edilmez", () => {
    // a1'i a2 vurdu; b1 sonra a2'yi öldürdü: bu a1'in intikamı değildir
    const s = statsOf([kill(10_000, "a2", "a1"), kill(11_000, "b1", "a2")]);
    expect(s("a1").tradedDeaths).toBe(0);
    expect(s("b1").tradeKills).toBe(0);
  });
});

describe("KAST", () => {
  test("hiç kill olmayan round herkese yazılır", () => {
    const s = statsOf([]);
    for (const p of PLAYERS) expect(s(p.id).kastRounds).toBe(1);
  });

  test("kill, asist, hayatta kalma ya da takas yeterlidir", () => {
    const s = statsOf([
      kill(10_000, "b1", "a1"), // takas edilecek
      kill(12_000, "a2", "b1", ["a3"]),
      kill(30_000, "b2", "a2"), // kill'i var
      kill(50_000, "b2", "a3"), // asisti var
      kill(70_000, "b2", "a4"), // hiçbir şeyi yok
    ]);
    expect(["a1", "a2", "a3", "a4", "a5"].map((id) => s(id).kastRounds)).toEqual([1, 1, 1, 0, 1]);
    expect(s("b1").kastRounds).toBe(1);
  });

  test("takım arkadaşını vurmak kill yerine geçmez", () => {
    const s = statsOf([kill(10_000, "a1", "a2"), kill(30_000, "b1", "a1")]);
    expect(s("a1").kastRounds).toBe(0);
  });

  test("kendi kendine ölen katkısız sayılır, spike'la ölen sayılmaz", () => {
    const s = statsOf([suicide(10_000, "a1"), spikeDeath(95_000, "b1")]);
    expect(s("a1").kastRounds).toBe(0);
    expect(s("b1").kastRounds).toBe(1);
  });
});

describe("çoklu kill", () => {
  test.each([
    [2, NO_MULTIKILL],
    [3, { ...NO_MULTIKILL, k3: 1 }],
    [4, { ...NO_MULTIKILL, k4: 1 }],
    [5, { ...NO_MULTIKILL, k5: 1 }],
  ])("bir roundda %i kill", (n, expected) => {
    const victims = ["b1", "b2", "b3", "b4", "b5"].slice(0, n);
    expect(statsOf(deaths(10_000, "a1", victims))("a1").multikills).toEqual(expected);
  });

  test("takım arkadaşı ve kendi kendine ölüm çoklu kill'e eklenmez", () => {
    const s = statsOf([
      kill(10_000, "a1", "b1"),
      kill(20_000, "a1", "b2"),
      kill(30_000, "a1", "a2"),
      { ...suicide(40_000, "a1"), killer: "a1" },
    ]);
    expect(s("a1").multikills).toEqual(NO_MULTIKILL);
  });

  test("farklı roundların kill'leri birleşmez", () => {
    const two = { winner: "A", kills: deaths(10_000, "a1", ["b1", "b2"]) };
    expect(statsOfRounds([two, two])("a1").multikills).toEqual(NO_MULTIKILL);
  });
});

describe("clutch", () => {
  const FOUR_MATES = ["a2", "a3", "a4", "a5"];

  test("kaybedilen 1v5 de deneme sayılır", () => {
    const s = statsOf([...deaths(10_000, "b1", FOUR_MATES), kill(80_000, "b2", "a1")], "B");
    expect(s("a1")).toMatchObject({ clutchAttempts: 1, clutchWins: 0 });
    expect(s("a1").clutchExpected).toBeCloseTo(CLUTCH_ODDS[5], 10);
  });

  test("durumun büyüklüğü tek kalınan andaki rakip sayısıdır", () => {
    // Önce iki rakip düştü: a1 tek kaldığında karşısında üç kişi var
    const s = statsOf(
      [
        ...deaths(5_000, "a1", ["b4", "b5"]),
        ...deaths(30_000, "b1", FOUR_MATES),
        ...deaths(80_000, "a1", ["b1", "b2", "b3"]),
      ],
      "A"
    );
    expect(s("a1")).toMatchObject({ clutchAttempts: 1, clutchWins: 1 });
    expect(s("a1").clutchExpected).toBeCloseTo(CLUTCH_ODDS[3], 10);
  });

  test("1v2'den 1v1'e dönen round iki takıma da birer deneme yazar", () => {
    const s = statsOf(
      [
        ...deaths(1_000, "a1", ["b3", "b4", "b5"]),
        ...deaths(40_000, "b1", FOUR_MATES), // a1: 1v2
        kill(80_000, "a1", "b2"), // b1: 1v1
        kill(90_000, "b1", "a1"),
      ],
      "B"
    );
    expect(s("a1")).toMatchObject({ clutchAttempts: 1, clutchWins: 0 });
    expect(s("a1").clutchExpected).toBeCloseTo(CLUTCH_ODDS[2], 10);
    expect(s("b1")).toMatchObject({ clutchAttempts: 1, clutchWins: 1 });
    expect(s("b1").clutchExpected).toBeCloseTo(CLUTCH_ODDS[1], 10);
  });

  test("beklenen değer roundlar boyunca toplanır", () => {
    const lost = {
      winner: "B",
      kills: [...deaths(10_000, "b1", FOUR_MATES), kill(80_000, "b1", "a1")],
    };
    const s = statsOfRounds([lost, lost, lost]);
    expect(s("a1").clutchAttempts).toBe(3);
    expect(s("a1").clutchExpected).toBeCloseTo(3 * CLUTCH_ODDS[5], 10);
  });

  test("karşıda kimse kalmadıysa tek kalmak clutch değildir", () => {
    const s = statsOf([
      ...deaths(5_000, "a1", ["b1", "b2", "b3", "b4", "b5"]),
      ...FOUR_MATES.map((id, i) => suicide(60_000 + i * 1_000, id)),
    ]);
    expect(s("a1").clutchAttempts).toBe(0);
  });

  test("round bittikten sonraki ölümler clutch yaratmaz", () => {
    const threeDown = deaths(10_000, "b1", ["a3", "a4", "a5"]);
    // Spike 60. saniyede çözüldü; a2 ondan sonra vuruldu
    const after = statsOf([...threeDown, kill(60_001, "b1", "a2")], "A", 60_000);
    expect(after("a1").clutchAttempts).toBe(0);
    const before = statsOf([...threeDown, kill(59_000, "b1", "a2")], "A", 60_000);
    expect(before("a1").clutchAttempts).toBe(1);
  });

  test("spike patlamasıyla ölüm kimseyi 1vX'e sokmaz", () => {
    const threeDown = deaths(10_000, "a1", ["b3", "b4", "b5"]);
    const s = statsOf([...threeDown, spikeDeath(95_000, "b2")], "A", 95_000);
    expect(s("b1").clutchAttempts).toBe(0);
  });

  test("beklenen kazanma, rakip sayısı arttıkça düşer", () => {
    const odds = CLUTCH_ODDS.slice(1);
    expect(odds).toHaveLength(5);
    expect([...odds].sort((x, y) => y - x)).toEqual(odds);
  });
});

describe("dirilen oyuncu", () => {
  test("iki ölümü de takas edilebilir, ilk ölümü bir kez sayılır", () => {
    const s = statsOf([
      kill(5_000, "b1", "a1"),
      kill(7_000, "a2", "b1"),
      kill(30_000, "b2", "a1"), // dirildi, yeniden öldü
      kill(33_000, "a2", "b2"),
    ]);
    expect(s("a1")).toMatchObject({ firstDeaths: 1, tradedDeaths: 2, kastRounds: 1 });
    expect(s("a2").tradeKills).toBe(2);
  });

  test("ikinci ölümü takımdan bir kişi daha eksiltmez", () => {
    // a1 iki kez, a2 ve a3 birer kez öldü: a4 ile a5 hâlâ ayakta
    const s = statsOf(deaths(10_000, "b1", ["a1", "a1", "a2", "a3"]), "B");
    for (const p of PLAYERS) expect(s(p.id).clutchAttempts).toBe(0);
  });
});

test("girdi değiştirilmez", () => {
  const kills = [kill(9_000, "b1", "a1"), kill(4_000, "a2", "b2")];
  const copy = structuredClone(kills);
  statsOf(kills);
  expect(kills).toEqual(copy);
});
