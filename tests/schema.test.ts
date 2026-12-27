import { describe, expect, test } from "vitest";
import type { Database } from "@/lib/domain/types";
import { integrityProblem, parseDatabase } from "@/lib/server/schema";
import {
  buildDownloaded,
  buildMatch,
  buildPlayer,
  buildStats,
  buildTeam,
  localIso,
} from "./helpers/server-builders";

/** Geçerli dosyayı okur; geçersizse testi düşürür. */
function parse(raw: unknown): Database {
  const result = parseDatabase(raw);
  if (!result.ok) throw new Error(result.error);
  return result.db;
}

const file = (over: Record<string, unknown> = {}) => ({
  version: 2,
  teams: [buildTeam()],
  matches: [buildMatch()],
  ...over,
});
const withMatch = (over: Record<string, unknown>) => file({ matches: [{ ...buildMatch(), ...over }] });
const withTeam = (over: Record<string, unknown>) => file({ teams: [{ ...buildTeam(), ...over }] });

describe("sürüm 1 geçişi", () => {
  const OLD_STATS = buildStats({ clutchAttempts: 2, clutchWins: 2, tradeKills: 5, tradedDeaths: 3 });
  /** Sürüm 1 dosyasında `version` alanı yoktur. */
  const migrate = (matches: unknown[]) => parse({ teams: [buildTeam()], matches }).matches;
  const old = (id: string, over = {}) =>
    buildDownloaded(id, { importVersion: undefined, seq: 1, playerStats: [OLD_STATS], ...over });

  test("dosya güncel sürüme yükselir", () => {
    expect(parse({ teams: [], matches: [] })).toEqual({ version: 2, teams: [], matches: [] });
  });

  test("indirilen maçta clutch ve intikam kill'i silinir, diğer istatistikler kalır", () => {
    const [stats] = migrate([old("k1")])[0].playerStats;
    expect(stats.clutchAttempts).toBeUndefined();
    expect(stats.clutchWins).toBeUndefined();
    expect(stats.tradeKills).toBeUndefined();
    expect(stats).toMatchObject({ kills: 15, deaths: 14, assists: 4, tradedDeaths: 3 });
  });

  test("elle girilen maça dokunulmaz", () => {
    const manual = buildMatch({ seq: 3, playerStats: [OLD_STATS] });
    expect(migrate([manual])).toEqual([manual]);
  });

  test("sıra yalnızca elle girilmiş maç olmayan günlerde silinir", () => {
    const matches = migrate([
      old("yalniz", { date: localIso("2026-03-10", "18:00") }),
      old("karisik", { date: localIso("2026-03-14", "18:00") }),
      buildMatch({ id: "elle", seq: 0 }), // 14 Mart
      old("baska-takim", { teamId: "team-2", date: localIso("2026-03-14", "18:00") }),
    ]);
    expect(matches.map((m) => m.seq)).toEqual([undefined, 1, 0, undefined]);
  });

  test("sürüm 2 dosyasında hiçbir şey silinmez", () => {
    const match = buildDownloaded("k1", { seq: 1, playerStats: [OLD_STATS] });
    expect(parse(file({ matches: [match] })).matches).toEqual([match]);
  });
});

describe("bozuk ya da kötü niyetli dosya", () => {
  test.each([
    ["null", null],
    ["dizi", []],
    ["metin", "teams"],
    ["sayı", 5],
    ["boş nesne", {}],
    ["takımlar dizi değil", file({ teams: {} })],
    ["maçlar null", file({ matches: null })],
    ["gelecek sürüm", file({ version: 3 })],
    ["sürüm metin", file({ version: "2" })],
    ["takım null", file({ teams: [null] })],
    ["takım adı boş", withTeam({ name: "" })],
    ["takım adı çok uzun", withTeam({ name: "a".repeat(101) })],
    ["takım kimliği sayı", withTeam({ id: 7 })],
    ["maç kimliği yok", withMatch({ id: undefined })],
    ["skor metin", withMatch({ roundsWon: "13" })],
    ["skor negatif", withMatch({ roundsWon: -1 })],
    ["tarih geçersiz", withMatch({ date: "2026-13-45" })],
    ["harita boş", withMatch({ map: "" })],
    ["not çok uzun", withMatch({ notes: "a".repeat(5001) })],
    ["istatistik nesne değil", withMatch({ playerStats: ["x"] })],
    ["kill küsuratlı", withMatch({ playerStats: [buildStats({ kills: 1.5 })] })],
    ["yüzde 100'den büyük", withMatch({ playerStats: [buildStats({ hsPct: 101 })] })],
  ])("%s reddedilir ve nedeni yazılır", (_name, raw) => {
    const result = parseDatabase(raw);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.length).toBeGreaterThan(0);
  });

  test("hatanın dosyadaki yeri yazılır", () => {
    const result = parseDatabase(withMatch({ playerStats: [buildStats({ kills: -1 })] }));
    expect(!result.ok && result.error).toMatch(/^matches\.0\.playerStats\.0\.kills: /);
  });

  test.each([
    "javascript:alert(1)",
    " JavaScript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///C:/gizli.txt",
    "bağlantı değil",
    42,
  ])("tehlikeli video adresi atılır, maç kalır: %s", (vodUrl) => {
    const [match] = parse(withMatch({ vodUrl })).matches;
    expect(match.id).toBe("m-1");
    expect(match.vodUrl).toBeUndefined();
  });

  test("geçerli video adresi kalır", () => {
    const vodUrl = "https://video.test/izle?v=1&t=30";
    expect(parse(withMatch({ vodUrl })).matches[0].vodUrl).toBe(vodUrl);
  });

  test("__proto__ anahtarı nesneleri kirletmez", () => {
    const text = JSON.stringify(withTeam({ failedMatches: { k1: 2 } }))
      .replace('"k1":2', '"k1":2,"__proto__":3')
      .replace('"version":2', '"version":2,"__proto__":{"polluted":true}')
      .replace('"id":"m-1"', '"id":"m-1","__proto__":{"polluted":true},"constructor":{"x":1}');
    const db = parse(JSON.parse(text));
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    for (const value of [db, db.matches[0], db.teams[0].failedMatches!]) {
      expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
      expect((value as unknown as Record<string, unknown>).polluted).toBeUndefined();
    }
    expect(db.teams[0].failedMatches!.k1).toBe(2);
  });

  test("tanınmayan alanlar atılır", () => {
    expect(parse(withTeam({ apiKey: "gizli" })).teams[0]).not.toHaveProperty("apiKey");
  });
});

describe("onarılabilen alanlar", () => {
  test("sonuç yoksa skordan bulunur, varsa korunur", () => {
    const resultFor = (over: Record<string, unknown>) => parse(withMatch(over)).matches[0].result;
    expect(resultFor({ result: undefined, roundsWon: 5, roundsLost: 13 })).toBe("loss");
    expect(resultFor({ result: "???", roundsWon: 12, roundsLost: 12 })).toBe("draw");
    // Rakip teslim oldu: skoru geride olan takım kazanmış olabilir
    expect(resultFor({ result: "win", roundsWon: 3, roundsLost: 5 })).toBe("win");
  });

  test("tanınmayan rol, tür, küme ve takım çeşidi varsayılana döner", () => {
    const db = parse({
      version: 2,
      teams: [
        { ...buildTeam(), kind: undefined, division: 99, players: [{ ...buildPlayer(), role: "igl" }] },
      ],
      matches: [{ ...buildMatch(), matchType: "turnuva", source: "riot" }],
    });
    expect(db.teams[0]).toMatchObject({ kind: "own", players: [{ role: "flex" }] });
    expect(db.teams[0].division).toBeUndefined();
    expect(db.matches[0]).toMatchObject({ matchType: "other", source: "manual" });
  });

  test("bozuk tek oyuncu kaydı sağlam oyuncuları silmez", () => {
    const result = parseDatabase(
      withTeam({ players: [buildPlayer(), { ...buildPlayer({ id: "pl-2" }), name: "" }] })
    );
    // Dosya reddedilebilir ya da yalnızca bozuk kayıt atılabilir; kadro sessizce silinemez
    if (result.ok) expect(result.db.teams[0].players.map((p) => p.id)).toContain("pl-1");
  });
});

describe("tutarlılık denetimi", () => {
  const db = (over: Partial<Database>): Database => ({
    version: 2,
    teams: [buildTeam()],
    matches: [buildMatch()],
    ...over,
  });

  test("tutarlı veride sorun yok", () => {
    expect(integrityProblem(db({}))).toBeNull();
    expect(integrityProblem(db({ teams: [], matches: [] }))).toBeNull();
  });

  test.each([
    ["aynı takım iki kez", db({ teams: [buildTeam(), buildTeam()] }), /takım.*team-1/],
    ["aynı maç iki kez", db({ matches: [buildMatch(), buildMatch()] }), /maç.*m-1/],
    ["takımı olmayan maç", db({ matches: [buildMatch({ teamId: "yok" })] }), /m-1.*takımı/],
  ])("%s bulunur", (_name, broken, message) => {
    expect(integrityProblem(broken)).toMatch(message);
  });
});

describe("sürüm 1'in denetlemediği değerler", () => {
  const stats = { playerId: "p1", kills: 12.5, deaths: 10, assists: 3 };
  const old = (match: object, team: object = {}) =>
    parseDatabase({
      teams: [{ ...buildTeam(), ...team }],
      matches: [{ ...buildMatch(), ...match }],
    });
  const first = (result: ReturnType<typeof parseDatabase>) => {
    if (!result.ok) throw new Error(result.error);
    return result.db.matches[0];
  };

  test("aralık dışı isteğe bağlı sayı silinir, dosya okunur", () => {
    const [ps] = first(
      old({ playerStats: [{ ...stats, hsPct: 145, kastPct: -1, adr: 130, firstKills: 2.5 }] })
    ).playerStats;
    expect(ps).toMatchObject({ kills: 13, deaths: 10, adr: 130 });
    expect([ps.hsPct, ps.kastPct, ps.firstKills]).toEqual([undefined, undefined, undefined]);
  });

  test("şemasız VOD bağlantısı korunur, metin olarak yazılmış bölge sayısı düzelir", () => {
    const m = first(old({ vodUrl: "youtu.be/abc", roundSummary: { pistolsWon: -1, siteHits: { A: "3", B: 2.5 } } }));
    expect(m.vodUrl).toBe("https://youtu.be/abc");
    expect(m.roundSummary).toEqual({ siteHits: { A: 3 } });
  });

  test("uzun metinler kısaltılır, hatalı not yeri silinir", () => {
    const m = first(old({ vodNotes: [{ id: "n1", roundNo: 0, timeSec: 9e9, tag: "", note: "a".repeat(2100) }] }));
    expect(m.vodNotes![0]).toMatchObject({ tag: "diğer" });
    expect(m.vodNotes![0].note).toHaveLength(2000);
    expect(m.vodNotes![0].roundNo).toBeUndefined();
  });

  test("yeni sürümün dosyası temizlenmez, reddedilir", () => {
    const bad = { ...buildMatch(), playerStats: [{ ...stats, kills: 12, hsPct: 145 }] };
    expect(parseDatabase({ version: 2, teams: [buildTeam()], matches: [bad] }).ok).toBe(false);
  });
});
