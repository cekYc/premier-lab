import { describe, expect, test } from "vitest";
import {
  findSide,
  IMPORT_VERSION,
  playersOf,
  premierTeamOf,
  readRemoteMatch,
  toMatch,
  type RemoteMatch,
} from "@/lib/henrikdev/parse-match";
import type { Match } from "@/lib/domain/types";
import { matchSchema } from "@/lib/server/schema";
import {
  BLUE,
  enemyOf,
  rawKill,
  rawMatch,
  rawPlayer,
  rawRound,
  rawSpikeDeath,
  RED,
  type Color,
  type MatchOptions,
  type RoundOptions,
} from "./helpers/raw-match";

/** puuid → kadrodaki kimlik: "r1" → "id-r1". */
const ROSTER = new Map([...RED, ...BLUE].map((p) => [p, `id-${p}`]));

const read = (raw: unknown): RemoteMatch => {
  const remote = readRemoteMatch(raw);
  if (!remote) throw new Error("maç okunamadı");
  return remote;
};

const outcome = (options: MatchOptions, side: string = "Red", ids = ROSTER) =>
  toMatch(read(rawMatch(options)), side, "t1", ids);

function parsed(options: MatchOptions, side: Color = "Red", ids = ROSTER): Match {
  const result = outcome(options, side, ids);
  if (!result.ok) throw new Error(result.error);
  return result.match;
}

const statsFor = (m: Match, puuid: string) =>
  m.playerStats.find((p) => p.playerId === `id-${puuid}`)!;

const repeat = (n: number, options: RoundOptions = {}) =>
  Array.from({ length: n }, () => rawRound(options));

describe("maç bilgileri", () => {
  test("temel alanlar bizim tarafımızdan okunur", () => {
    const options = { rounds: [...repeat(13), ...repeat(7, { winner: "Blue" })] };
    expect(parsed(options, "Blue")).toMatchObject({
      id: "hd-t1-mac-1",
      teamId: "t1",
      source: "henrikdev",
      sourceMatchId: "mac-1",
      importVersion: IMPORT_VERSION,
      date: "2026-11-15T18:30:00.000Z",
      season: "e11a6",
      map: "Haven",
      opponent: "Kızılırmak",
      opponentTag: "KZL",
      matchType: "premier",
      roundsWon: 7,
      roundsLost: 13,
      result: "loss",
    });
    expect(parsed(options, "Red")).toMatchObject({ opponent: "Yeşilırmak", result: "win" });
  });

  test("12-12 biten maç beraberliktir", () => {
    const rounds = [...repeat(12), ...repeat(12, { winner: "Blue" })];
    expect(parsed({ rounds }).result).toBe("draw");
    expect(parsed({ rounds }, "Blue").result).toBe("draw");
  });

  test("teslim olunan maçta oynanmayan roundlar atılır", () => {
    // Red 7-4 öndeyken teslim oldu; liste 13'e tamamlanmış
    const rounds = [
      ...repeat(7),
      ...repeat(4, { winner: "Blue" }),
      ...repeat(9, { winner: "Blue", result: "Surrendered" }),
    ];
    const m = parsed({ rounds, score: [7, 4], winner: "Blue" });
    expect(m).toMatchObject({ roundsWon: 7, roundsLost: 4, result: "loss" });
    expect(m.rounds).toHaveLength(11);
    expect(statsFor(m, "r1").acs).toBe(364); // 4000 / 11, 20'ye bölünmez
    expect(parsed({ rounds, score: [7, 4], winner: "Blue" }, "Blue").result).toBe("win");
  });

  test("round dökümü yoksa skor ve ortalamalar yine okunur", () => {
    const m = parsed({ score: [13, 7] });
    expect(m).toMatchObject({ roundsWon: 13, roundsLost: 7, result: "win", rounds: undefined });
    expect(statsFor(m, "r1")).toMatchObject({ acs: 200, adr: 150, hsPct: 25, kastPct: undefined });
  });

  test.each<[string, MatchOptions, string]>([
    ["bitmemiş maç", { score: [5, 3], metadata: { is_completed: false } }, "Red"],
    ["tarihi olmayan maç", { score: [13, 3], metadata: { started_at: null } }, "Red"],
    ["skoru olmayan maç", { score: [0, 0] }, "Red"],
    ["tanınmayan taraf", { score: [13, 3] }, "Green"],
  ])("%s hata metniyle döner", (_name, options, side) => {
    const result = outcome(options, side);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.length).toBeGreaterThan(5);
  });

  test.each([[null], [undefined], ["metin"], [42], [[]], [{}], [{ metadata: {} }]])(
    "maç olmayan yanıt %j null döner",
    (value) => {
      expect(readRemoteMatch(value)).toBeNull();
    }
  );
});

describe("roundlar", () => {
  test.each([
    ["Elimination", "elimination"],
    ["Defuse", "defuse"],
    ["Detonate", "detonation"],
    ["", "time"],
    ["Yeni Sonuç", undefined],
    [null, undefined],
  ])("sonuç %j → %s", (result, expected) => {
    expect(parsed({ rounds: [rawRound({ result })] }).rounds![0].winMethod).toBe(expected);
  });

  test("0'dan başlayan kill numarası doğru round'a yazılır", () => {
    const { rounds } = parsed({
      rounds: repeat(2),
      kills: [rawKill(1, 9_000, "b1", "r3"), rawKill(0, 8_000, "r2", "b4"), rawKill(1, 15_000, "r1", "b1")],
    });
    expect(rounds!.map((r) => r.number)).toEqual([1, 2]);
    expect(rounds![0]).toMatchObject({ firstKillByUs: true, firstKillPlayerId: "id-r2" });
    expect(rounds![0].firstDeathPlayerId).toBeUndefined();
    expect(rounds![1]).toMatchObject({ firstKillByUs: false, firstDeathPlayerId: "id-r3" });
    expect(rounds![1].firstKillPlayerId).toBeUndefined();
  });

  test("kill'i olmayan roundda ilk kill bilinmez", () => {
    const { rounds } = parsed({ rounds: repeat(1) });
    expect(rounds![0].firstKillByUs).toBeUndefined();
  });

  test.each([
    [1_999, "eco"],
    [2_000, "force"],
    [3_599, "force"],
    [3_600, "full"],
  ])("ortalama ekipman %i kredi: %s", (value, expected) => {
    const rounds = [rawRound(), rawRound({ loadout: { Red: value, Blue: 5_000 } })];
    expect(parsed({ rounds }).rounds![1]).toMatchObject({ ourBuy: expected, theirBuy: "full" });
    expect(parsed({ rounds }, "Blue").rounds![1]).toMatchObject({ ourBuy: "full", theirBuy: expected });
  });

  test("1. ve 13. round pistoldür, 25. round değildir", () => {
    const rounds = parsed({ rounds: repeat(26) }).rounds!;
    expect(rounds.filter((r) => r.ourBuy === "pistol").map((r) => r.number)).toEqual([1, 13]);
    expect(rounds[24].ourBuy).toBe("full");
  });
});

describe("plant", () => {
  const only = (options: RoundOptions, kills: ReturnType<typeof rawKill>[] = []) =>
    parsed({ rounds: [rawRound(options)], kills }).rounds![0];

  test("kuran takım ve bölge", () => {
    expect(only({ plant: { by: "r1", site: "C" } })).toMatchObject({ plantedBy: "us", site: "C" });
    expect(only({ winner: "Blue", plant: { by: "b1", site: "A" } })).toMatchObject({
      plantedBy: "them",
      site: "A",
    });
    expect(only({})).toMatchObject({ plantedBy: undefined, site: undefined });
  });

  test("rakip elendikten sonra kurulan spike round'u etkilemez", () => {
    const wipe = BLUE.map((victim, i) => rawKill(0, 10_000 + i * 5_000, "r1", victim)); // son kill 30. sn
    expect(only({ plant: { by: "r1", atMs: 31_000 } }, wipe).plantedBy).toBeUndefined();
    expect(only({ plant: { by: "r1", atMs: 29_000 } }, wipe).plantedBy).toBe("us");
  });

  test("çözülen spike her zaman geçerli bir plant'tir", () => {
    // b1 önce öldü, dirildi; dört arkadaşı düştükten sonra spike'ı tek başına çözdü
    const allDiedOnce = BLUE.map((victim, i) => rawKill(0, 10_000 + i * 5_000, "r1", victim));
    const defused = { by: "b1", atMs: 80_000 };
    const r = only(
      { winner: "Blue", result: "Defuse", plant: { by: "r1", atMs: 50_000 }, defuse: defused },
      allDiedOnce
    );
    expect(r.plantedBy).toBe("us");
  });

  test("süre dolduktan sonra kurulan spike sayılmaz", () => {
    const late = { winner: "Blue" as const, result: "", plant: { by: "r1", atMs: 100_500 } };
    expect(only(late)).toMatchObject({ plantedBy: undefined, winMethod: "time", side: "attack" });
  });
});

describe("taraflar", () => {
  const sides = (rounds: ReturnType<typeof rawRound>[], side: Color = "Red") =>
    parsed({ rounds, score: [13, 11] }, side).rounds!.map((r) => r.side);

  test("kazananın rolünden okunur", () => {
    const rounds = [
      rawRound({ winner: "Red", role: "Defense" }),
      rawRound({ winner: "Blue", role: "Attack" }),
      rawRound({ winner: "Red" }), // rol yok: yarının kalanından
    ];
    expect(sides(rounds)).toEqual(["defense", "defense", "defense"]);
    expect(sides(rounds, "Blue")).toEqual(["attack", "attack", "attack"]);
  });

  test("tek bir plant bütün normal roundların tarafını belirler", () => {
    // 15. round'da Red kurdu: ikinci yarıda Red, ilk yarıda Blue saldırıyor
    const rounds = repeat(24);
    rounds[14] = rawRound({ plant: { by: "r1" } });
    const expected = [...Array(12).fill("defense"), ...Array(12).fill("attack")];
    expect(sides(rounds)).toEqual(expected);
    expect(parsed({ rounds }).startedSide).toBe("defense");
  });

  test("hiç kanıt yoksa Red saldırıyla başlar", () => {
    expect(sides(repeat(13), "Red")).toEqual([...Array(12).fill("attack"), "defense"]);
    expect(sides(repeat(13), "Blue")).toEqual([...Array(12).fill("defense"), "attack"]);
  });

  test("uzatmada ilk yarının saldıranı 25. round'da savunabilir", () => {
    // Red ilk yarı saldırdı; 26. round'da da Red kurduysa 25'te Blue saldırmıştır
    const rounds = repeat(28);
    rounds[0] = rawRound({ plant: { by: "r1" } });
    rounds[25] = rawRound({ plant: { by: "r2" } });
    const red = sides(rounds);
    expect([red[0], red[23]]).toEqual(["attack", "defense"]);
    expect(red.slice(24)).toEqual(["defense", "attack", "defense", "attack"]);
  });

  test("uzatmada kanıt yoksa taraf bilinmez", () => {
    const rounds = repeat(26);
    rounds[0] = rawRound({ plant: { by: "r1" } });
    expect(sides(rounds).slice(22)).toEqual(["defense", "defense", undefined, undefined]);
  });
});

describe("oyuncular", () => {
  test("kill, hasar ve ekonomi alanları", () => {
    const m = parsed({
      rounds: repeat(20),
      players: [
        ...RED.map((p) =>
          rawPlayer(p, {
            agent: { name: "Omen" },
            stats: {
              ...{ score: 4_610, kills: 18, deaths: 12, assists: 6 },
              ...{ headshots: 10, bodyshots: 25, legshots: 5, damage: { dealt: 2_950 } },
            },
          })
        ),
        ...BLUE.map((p) => rawPlayer(p)),
      ],
      kills: [rawKill(0, 10_000, "r1", "b1")],
    });
    expect(m.playerStats).toHaveLength(5);
    expect(statsFor(m, "r1")).toMatchObject({
      ...{ agent: "Omen", kills: 18, deaths: 12, assists: 6 },
      ...{ acs: 231, adr: 147.5, hsPct: 25, creditsSpent: 48_000 }, // 230,5 yukarı yuvarlanır
      ...{ firstKills: 1, firstDeaths: 0, kastPct: 100 },
    });
  });

  test("ADR'ye yalnızca rakibe verilen hasar girer", () => {
    const m = parsed({
      rounds: [
        rawRound({
          damage: [
            ["r1", "b1", 140],
            ["r1", "r2", 60], // takım arkadaşı
            ["r1", "r1", 999], // spike patlaması
          ],
        }),
        rawRound({ damage: [["r1", "b2", 100]] }),
      ],
    });
    expect(statsFor(m, "r1").adr).toBe(120); // 240 / 2 round
    expect(statsFor(m, "r2").adr).toBe(0);
  });

  test("spike ölümü ilk ölüm, takas ya da kayıp KAST yazdırmaz", () => {
    const m = parsed({
      rounds: [rawRound({ result: "Detonate", plant: { by: "r1", atMs: 40_000 } })],
      kills: [rawSpikeDeath(0, 85_100, "b1")],
    });
    expect(m.rounds![0].firstKillByUs).toBeUndefined();
    expect(statsFor(m, "r1")).toMatchObject({ firstKills: 0, kastPct: 100 });
    const theirs = parsed(
      {
        rounds: [rawRound({ result: "Detonate", plant: { by: "r1", atMs: 40_000 } })],
        kills: [rawSpikeDeath(0, 85_100, "b1")],
      },
      "Blue"
    );
    expect(statsFor(theirs, "b1")).toMatchObject({ firstDeaths: 0, tradedDeaths: 0, kastPct: 100 });
  });

  test("spike patladıktan sonraki ölüm clutch yaratmaz, önceki yaratır", () => {
    const clutches = (lastDeathMs: number) => {
      const kills = ["b2", "b3", "b4", "b5"].map((v, i) =>
        rawKill(0, i === 3 ? lastDeathMs : 10_000 + i * 10_000, "r1", v)
      );
      const rounds = [rawRound({ result: "Detonate", plant: { by: "r1", atMs: 40_000 } })];
      return statsFor(parsed({ rounds, kills }, "Blue"), "b1").clutchAttempts;
    };
    expect(clutches(84_000)).toBe(1); // patlama 85. saniyede
    expect(clutches(85_500)).toBe(0);
  });

  test("kill listesi yoksa türetilen alanlar 0 değil boştur", () => {
    const s = statsFor(parsed({ rounds: repeat(5) }), "r1");
    for (const key of ["kastPct", "firstKills", "tradedDeaths", "clutchAttempts", "multikills"] as const)
      expect(s[key]).toBeUndefined();
  });

  test("adı boş gelen oyuncu adsız sayılır, puuid'siyle eşleşir", () => {
    const players = [
      rawPlayer("r1", { name: "", tag: "" }),
      ...[...RED.slice(1), ...BLUE].map((p) => rawPlayer(p)),
    ];
    const remote = read(rawMatch({ score: [13, 5], players }));
    expect(playersOf(remote, "Red")[0]).toEqual({
      puuid: "r1",
      name: undefined,
      tag: undefined,
      agent: "Sova",
    });
    expect(parsed({ score: [13, 5], players }).playerStats[0].playerId).toBe("id-r1");
  });

  test("kadroda olmayan adsız oyuncular birbirine karışmaz", () => {
    const players = [...RED, ...BLUE].map((p) => rawPlayer(p, { name: "", tag: "" }));
    const m = parsed({ score: [13, 5], players }, "Red", new Map());
    expect(new Set(m.playerStats.map((p) => p.playerId)).size).toBe(5);
  });

  test("zamanı bilinmeyen kill ilk kill olmaz", () => {
    const untimed = { ...rawKill(0, 0, "b1", "r1"), time_in_round_in_ms: null as unknown as number };
    const m = parsed({ rounds: repeat(1), kills: [rawKill(0, 12_000, "r2", "b2"), untimed] });
    expect(m.rounds![0].firstKillByUs).not.toBe(false);
  });
});

describe("takım bulma", () => {
  const remote = read(rawMatch({ score: [13, 5] }));

  test("Premier adı ve etiketiyle", () => {
    expect(findSide(remote, { name: "yeşilırmak", tag: "ysl" })).toBe("Blue");
    expect(findSide(remote, { name: " Kızılırmak " })).toBe("Red");
    expect(findSide(remote, { name: "Kızılırmak", tag: "BASKA" })).toBeNull();
    expect(findSide(remote, { name: "Sakarya" })).toBeNull();
  });

  test("adı değişse de takım kimliğiyle bulunur", () => {
    expect(findSide(remote, { name: "Eski Ad", ids: ["roster-Blue"] })).toBe("Blue");
  });

  test("iki takım da aynı adı taşıyorsa tahmin yapılmaz", () => {
    const raw = rawMatch({ score: [13, 5] });
    raw.teams[1].premier_roster.name = "Kızılırmak";
    expect(findSide(read(raw), { name: "Kızılırmak" })).toBeNull();
    expect(findSide(read(raw), { name: "Kızılırmak", tag: "KZL" })).toBe("Red");
  });

  test("oyuncunun o maçtaki takımı", () => {
    expect(premierTeamOf(remote, "oyuncu B2", "tst")).toEqual({ name: "Yeşilırmak", tag: "YSL" });
    expect(premierTeamOf(remote, "Yabancı", "TST")).toBeNull();
  });
});

describe("bozuk yanıt", () => {
  type Path = (string | number)[];

  /** JSON'daki her anahtarın yolu; dizilerde ilk iki öğe yeterli. */
  function pathsOf(value: unknown, path: Path = []): Path[] {
    if (value === null || typeof value !== "object") return [];
    const entries: [string | number, unknown][] = Array.isArray(value)
      ? value.slice(0, 2).map((v, i) => [i, v])
      : Object.entries(value);
    return entries.flatMap(([key, v]) => [[...path, key], ...pathsOf(v, [...path, key])]);
  }

  /** Yoldaki değeri değiştirir; `replacement` verilmezse siler. */
  function damaged(source: unknown, path: Path, replacement?: { value: unknown }): unknown {
    const copy = structuredClone(source);
    let parent = copy as Record<string | number, unknown>;
    for (const key of path.slice(0, -1)) parent = parent[key] as typeof parent;
    const last = path[path.length - 1];
    if (replacement) parent[last] = replacement.value;
    else delete parent[last];
    return copy;
  }

  /** NaN ve sonsuz, bozuk alanın sessizce hesaba karıştığını gösterir. */
  const allFinite = (value: unknown): boolean =>
    typeof value === "number"
      ? Number.isFinite(value)
      : value === null || typeof value !== "object" || Object.values(value).every(allFinite);

  const source = rawMatch({
    rounds: [
      rawRound({ role: "Attack", plant: { by: "r1" }, damage: [["r1", "b1", 150]] }),
      rawRound({ winner: "Blue", result: "Defuse", plant: { by: "r2" }, defuse: { by: "b1", atMs: 70_000 } }),
    ],
    kills: [rawKill(0, 9_000, "r1", "b1", ["r2"]), rawSpikeDeath(1, 90_000, "r3")],
    score: [13, 5],
  });
  const paths = pathsOf(source);

  test("sağlam hâli okunur", () => {
    expect(paths.length).toBeGreaterThan(150);
    expect(toMatch(read(source), "Red", "t1", ROSTER).ok).toBe(true);
  });

  test.each<[string, { value: unknown } | undefined]>([
    ["silinince", undefined],
    ["null olunca", { value: null }],
    ["metin olunca", { value: "bozuk" }],
    ["boş metin olunca", { value: "" }],
    ["sayı olunca", { value: 42 }],
    ["eksi sayı olunca", { value: -1 }],
    ["boş dizi olunca", { value: [] }],
    ["boş nesne olunca", { value: {} }],
    ["null dizisi olunca", { value: [null, null] }],
  ])("herhangi bir alan %s hata fırlatılmaz", (_name, replacement) => {
    const broken: string[] = [];
    for (const path of paths) {
      const remote = readRemoteMatch(damaged(source, path, replacement));
      if (!remote) continue;
      for (const side of ["Red", "Blue"] as const) {
        const result = toMatch(remote, side, "t1", ROSTER);
        if (result.ok ? !allFinite(result.match) : !result.error) broken.push(path.join("."));
        playersOf(remote, side);
        findSide(remote, { name: "Kızılırmak", tag: enemyOf(side) });
      }
      premierTeamOf(remote, "Oyuncu r1", "TST");
    }
    expect(broken).toEqual([]);
  });

  test("boş harita adı bilinmeyen harita sayılır", () => {
    const m = parsed({ score: [13, 5], metadata: { map: { id: "yeni", name: "" } } });
    expect(m.map).toBe("Bilinmeyen harita");
  });

  test("çevrilen her maç veritabanı şemasına uyar", () => {
    const rejected: string[] = [];
    for (const value of ["", "uzun ".repeat(50), -1, 0.5, 1e9])
      for (const path of paths) {
        const remote = readRemoteMatch(damaged(source, path, { value }));
        const result = remote && toMatch(remote, "Red", "t1", ROSTER);
        if (result?.ok && !matchSchema.safeParse(result.match).success)
          rejected.push(`${path.join(".")} = ${String(value).slice(0, 10)}`);
      }
    expect(rejected).toEqual([]);
  });

  test("sağlam maç veritabanı şemasına uyar", () => {
    const result = toMatch(read(source), "Red", "t1", ROSTER);
    expect(result.ok && matchSchema.safeParse(result.match).success).toBe(true);
  });
});
