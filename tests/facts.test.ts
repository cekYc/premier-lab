import { describe, expect, test } from "vitest";
import { extractFacts, isPistol, playedRounds } from "@/lib/analysis/facts";
import type { RoundSummary } from "@/lib/domain/types";
import { match, round } from "./helpers/match";

const factsOf = (...rounds: ReturnType<typeof round>[]) => extractFacts(match({ rounds }));

describe("round dökümünden", () => {
  test("teslim olunan roundlar oynanmış sayılmaz", () => {
    const f = extractFacts(
      match({
        roundsWon: 13,
        roundsLost: 1,
        rounds: [
          round(1, { won: true, side: "attack" }),
          round(2, { won: false, side: "attack" }),
          round(3, { won: true, side: "attack", winMethod: "surrender" }),
          round(4, { won: true, side: "attack", winMethod: "surrender" }),
        ],
      })
    );
    expect(f.rounds).toEqual({ won: 1, played: 2 });
    expect(f.attack).toEqual({ won: 1, played: 2 });
  });

  test("pistol yalnızca 1. ve 13. round'dur", () => {
    const numbers = Array.from({ length: 30 }, (_, i) => i + 1);
    expect(numbers.filter((number) => isPistol({ number }))).toEqual([1, 13]);
    const f = factsOf(...numbers.map((n) => round(n, { won: n === 13 || n === 25 })));
    expect(f.pistol).toEqual({ won: 1, played: 2 });
  });

  test("pistol sonrası yalnızca kazanılan pistolün ardından sayılır", () => {
    const f = factsOf(
      round(1, { won: true }),
      round(2, { won: false }),
      round(3, { won: true }),
      round(13, { won: false }),
      round(14, { won: true })
    );
    expect(f.afterPistolWin).toEqual({ won: 0, played: 1 });
  });

  test("iki pistol de kazanıldıysa iki round sayılır", () => {
    const f = factsOf(
      round(14, { won: true }),
      round(13, { won: true }),
      round(2, { won: false }),
      round(1, { won: true })
    );
    expect(f.afterPistolWin).toEqual({ won: 1, played: 2 });
  });

  test("uzatmada tarafı bilinmeyen round iki tarafa da yazılmaz", () => {
    const f = factsOf(
      round(1, { won: true, side: "attack" }),
      round(13, { won: true, side: "defense" }),
      round(25, { won: true }),
      round(26, { won: false })
    );
    expect(f.rounds).toEqual({ won: 3, played: 4 });
    expect(f.attack).toEqual({ won: 1, played: 1 });
    expect(f.defense).toEqual({ won: 1, played: 1 });
  });

  test("alım türleri pistol roundlarını içermez", () => {
    const f = factsOf(
      round(1, { won: true, ourBuy: "full", theirBuy: "full" }),
      round(2, { won: true, ourBuy: "force", theirBuy: "eco" }),
      round(3, { won: true, ourBuy: "full", theirBuy: "eco" }),
      round(4, { won: false, ourBuy: "full", theirBuy: "full" }),
      round(5, { won: true, ourBuy: "full", theirBuy: "full" }),
      round(6, { won: false, ourBuy: "eco", theirBuy: "eco" }),
      round(7, { won: true, ourBuy: "full", theirBuy: "force" }),
      round(8, { won: false }) // alımı bilinmiyor
    );
    expect(f.buys).toEqual({
      eco: { won: 0, played: 1 },
      force: { won: 1, played: 1 },
      full: { won: 3, played: 4 },
    });
    expect(f.evenBuy).toEqual({ won: 1, played: 2 });
    expect(f.antiEco).toEqual({ won: 2, played: 2 });
  });

  test("plant sonrası bizim, retake rakibin plant'inden sayılır", () => {
    const f = factsOf(
      round(1, { won: true, side: "attack", plantedBy: "us", site: "A" }),
      round(2, { won: false, side: "attack", plantedBy: "us", site: "A" }),
      round(3, { won: true, side: "attack" }),
      round(13, { won: true, side: "defense", plantedBy: "them", site: "B" }),
      round(14, { won: true, side: "defense" })
    );
    expect(f.postPlant).toEqual({ won: 1, played: 2 });
    expect(f.retake).toEqual({ won: 1, played: 1 });
    expect(f.sites).toEqual({ A: 2 }); // rakibin kurduğu B bizim tercihimiz değil
  });

  test("sonucu etkilemeyen plant bölge tercihine girmez", () => {
    // Bölge yazılı ama plant round bittikten sonra: plantedBy boş
    const f = factsOf(round(1, { won: true, side: "attack", site: "A" }));
    expect(f.sites).toEqual({});
    expect(f.postPlant).toEqual({ won: 0, played: 0 });
  });

  test("ilk kill'i bilinmeyen round iki gruba da girmez", () => {
    const f = factsOf(
      round(1, { won: true, firstKillByUs: true }),
      round(2, { won: false, firstKillByUs: true }),
      round(3, { won: true, firstKillByUs: false }),
      round(4, { won: true })
    );
    expect(f.openingWon).toEqual({ won: 1, played: 2 });
    expect(f.openingLost).toEqual({ won: 1, played: 1 });
  });

  test("maçın round sırası değiştirilmez", () => {
    const m = match({ rounds: [round(3), round(1), round(2)] });
    extractFacts(m);
    expect(playedRounds(m).map((r) => r.number)).toEqual([3, 1, 2]);
  });
});

describe("elle girilen özetten", () => {
  const PAIRS = [
    ["pistol", "pistolsWon", "pistolsPlayed"],
    ["attack", "attackWon", "attackPlayed"],
    ["defense", "defenseWon", "defensePlayed"],
    ["postPlant", "postPlantWon", "plantsFor"],
    ["retake", "retakesWon", "plantsAgainst"],
    ["eco", "ecoWon", "ecoPlayed"],
    ["force", "forceWon", "forcePlayed"],
    ["full", "fullWon", "fullPlayed"],
  ] as const;

  const tallyOf = (key: (typeof PAIRS)[number][0], roundSummary: RoundSummary) => {
    const f = extractFacts(match({ roundsWon: 13, roundsLost: 7, roundSummary }));
    return key === "eco" || key === "force" || key === "full" ? f.buys[key] : f[key];
  };

  test.each(PAIRS)("%s: çiftin tek yarısı veri yok demektir", (key, won, played) => {
    expect(tallyOf(key, { [won]: 2, [played]: 6 })).toEqual({ won: 2, played: 6 });
    expect(tallyOf(key, { [won]: 2 })).toBeUndefined();
    expect(tallyOf(key, { [played]: 6 })).toBeUndefined();
    expect(tallyOf(key, {})).toBeUndefined();
  });

  test("oynanandan çok kazanılan geçersizdir", () => {
    expect(tallyOf("attack", { attackWon: 7, attackPlayed: 6 })).toBeUndefined();
  });

  test("round toplamı skordan gelir, dökümü gereken alanlar boş kalır", () => {
    const f = extractFacts(match({ roundsWon: 13, roundsLost: 7 }));
    expect(f.rounds).toEqual({ won: 13, played: 20 });
    expect(f.evenBuy).toBeUndefined();
    expect(f.antiEco).toBeUndefined();
    expect(f.openingWon).toBeUndefined();
    expect(f.openingLost).toBeUndefined();
    expect(f.afterPistolWin).toBeUndefined();
    expect(f.sites).toEqual({});
  });

  test("bölge sayıları kopyalanır", () => {
    const siteHits = { A: 4, B: 2 };
    const f = extractFacts(match({ roundsWon: 13, roundsLost: 7, roundSummary: { siteHits } }));
    expect(f.sites).toEqual({ A: 4, B: 2 });
    expect(f.sites).not.toBe(siteHits);
  });

  test("boş round listesi özetin önüne geçmez", () => {
    const f = extractFacts(
      match({ roundsWon: 13, roundsLost: 7, rounds: [], roundSummary: { pistolsWon: 1, pistolsPlayed: 2 } })
    );
    expect(f.pistol).toEqual({ won: 1, played: 2 });
    expect(f.rounds.played).toBe(20);
  });
});
