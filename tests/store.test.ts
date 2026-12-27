import fs from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { Match } from "@/lib/domain/types";
import {
  backupDb,
  clearDb,
  CorruptDatabaseError,
  deleteMatch,
  deleteTeam,
  getMatch,
  getTeam,
  listMatches,
  listOpponents,
  listOwnTeams,
  moveMatch,
  readDb,
  replaceDb,
  saveMatch,
  saveTeam,
  updateDb,
  updateMatch,
} from "@/lib/server/store";
import {
  buildDownloaded,
  buildMatch,
  buildPlayer,
  buildStats,
  buildTeam,
  localIso,
  manualIso,
} from "./helpers/server-builders";
import {
  backupNames,
  readRaw,
  seedDb,
  storagePath,
  isolateStorage,
  writeRaw,
} from "./helpers/server-storage";

isolateStorage();
afterEach(() => void vi.useRealTimers());

const DAY = "2026-03-14";
const at = (clock: string) => localIso(DAY, clock);
/** Takımın maçları, yeniden eskiye. */
const order = (teamId = "team-1") => listMatches(teamId).map((m) => m.id);

describe("dosya yok", () => {
  test("veri boş sayılır ve okumak dosya oluşturmaz", () => {
    expect(readDb()).toEqual({ version: 2, teams: [], matches: [] });
    expect(fs.existsSync(storagePath("db.json"))).toBe(false);
  });

  test("silinecek bir şey yoksa yedek alınmaz", () => {
    expect(clearDb()).toBeNull();
    expect(backupNames()).toEqual([]);
  });
});

describe("bozuk dosya", () => {
  const BROKEN = [
    ["yarım kalmış JSON", '{"version":2,"teams":['],
    ["boş dosya", ""],
    ["dizi", "[]"],
    ["takım listesi olmayan nesne", '{"version":2,"matches":[]}'],
    ["gelecek sürüm", '{"version":99,"teams":[],"matches":[]}'],
  ] as const;

  const WRITES: [string, () => unknown][] = [
    ["saveTeam", () => saveTeam(buildTeam())],
    ["saveMatch", () => saveMatch(buildMatch())],
    ["deleteTeam", () => deleteTeam("team-1")],
    ["deleteMatch", () => deleteMatch("m-1")],
    ["updateMatch", () => updateMatch("m-1", () => {})],
    ["moveMatch", () => moveMatch("m-1", "later")],
  ];

  test.each(BROKEN)("%s: okuma hata verir, dosyaya dokunmaz", (_name, content) => {
    writeRaw("db.json", content);
    expect(() => readDb()).toThrow(CorruptDatabaseError);
    expect(readRaw("db.json")).toBe(content);
  });

  test.each(WRITES)("%s bozuk dosyanın üzerine yazmaz", (_name, write) => {
    writeRaw("db.json", "{bozuk");
    expect(write).toThrow(CorruptDatabaseError);
    expect(readRaw("db.json")).toBe("{bozuk");
  });

  test("clearDb önce bozuk dosyayı olduğu gibi yedekler, sonra boşaltır", () => {
    writeRaw("db.json", "{bozuk");
    const name = clearDb();
    expect(backupNames()).toEqual([name]);
    expect(readRaw(`backups/${name}`)).toBe("{bozuk");
    expect(readDb().teams).toEqual([]);
  });

  test("replaceDb bozuk dosyayı yedekler ve yeni veriyi yazar", () => {
    writeRaw("db.json", "{bozuk");
    const name = replaceDb({ version: 2, teams: [buildTeam()], matches: [] });
    expect(readRaw(`backups/${name}`)).toBe("{bozuk");
    expect(getTeam("team-1")?.name).toBe("Kuzey Ekibi");
  });
});

describe("yazma", () => {
  test("değişiklik hata verirse hiçbir şey yazılmaz", () => {
    saveTeam(buildTeam());
    const before = readRaw("db.json");
    expect(() =>
      updateDb((db) => {
        db.teams = [];
        throw new Error("dur");
      })
    ).toThrow("dur");
    expect(readRaw("db.json")).toBe(before);
  });

  test("geçici dosya bırakmaz", () => {
    saveTeam(buildTeam());
    saveTeam(buildTeam({ name: "Yeni Ad" }));
    expect(fs.readdirSync(storagePath())).toEqual(["db.json"]);
  });

  test("dönen nesneyi değiştirmek kayıtlı veriyi değiştirmez", () => {
    const saved = buildTeam({ players: [buildPlayer()] });
    saveTeam(saved);
    saveMatch(buildMatch());
    saved.name = "Değişti";
    getTeam("team-1")!.players.push(buildPlayer({ id: "pl-2" }));
    getMatch("m-1")!.map = "Bind";
    listMatches("team-1")[0].map = "Bind";
    readDb().teams.length = 0;

    expect(getTeam("team-1")).toMatchObject({ name: "Kuzey Ekibi", players: [{ id: "pl-1" }] });
    expect(getMatch("m-1")!.map).toBe("Ascent");
  });
});

describe("yedekler", () => {
  /** Her yedek farklı bir saniyeye düşsün diye saat elle ilerletilir. */
  const backupAt = (second: number, content: string) => {
    vi.setSystemTime(new Date(Date.UTC(2026, 2, 14, 10, 0, second)));
    writeRaw("db.json", content);
    return backupDb();
  };

  test("en yeni 20 yedek saklanır", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const names = Array.from({ length: 23 }, (_, i) => backupAt(i, `içerik ${i}`));
    expect(backupNames()).toEqual(names.slice(3));
    expect(readRaw(`backups/${names[22]}`)).toBe("içerik 22");
  });

  test("içerik değişmediyse yeni yedek açılmaz", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const first = backupAt(1, "aynı");
    expect(backupAt(2, "aynı")).toBe(first);
    expect(backupNames()).toEqual([first]);
    backupAt(3, "farklı");
    expect(backupNames()).toHaveLength(2);
  });
});

describe("takımlar", () => {
  test("kendi takımlarım ve rakipler ayrı listelenir", () => {
    saveTeam(buildTeam());
    saveTeam(buildTeam({ id: "opp-1", kind: "opponent" }));
    expect(listOwnTeams().map((t) => t.id)).toEqual(["team-1"]);
    expect(listOpponents().map((t) => t.id)).toEqual(["opp-1"]);
    expect(getTeam("yok")).toBeNull();
  });

  test("aynı kimlikle kaydetmek takımı yeniler, çoğaltmaz", () => {
    saveTeam(buildTeam());
    saveTeam(buildTeam({ name: "Yeni Ad" }));
    expect(listOwnTeams().map((t) => t.name)).toEqual(["Yeni Ad"]);
  });

  test("takım silinince yalnızca kendi maçları gider, önce yedek alınır", () => {
    saveTeam(buildTeam());
    saveTeam(buildTeam({ id: "team-2" }));
    saveMatch(buildMatch({ id: "m-1" }));
    saveMatch(buildMatch({ id: "m-2", teamId: "team-2" }));
    const before = readRaw("db.json");
    deleteTeam("team-1");

    expect(readDb().teams.map((t) => t.id)).toEqual(["team-2"]);
    expect(readDb().matches.map((m) => m.id)).toEqual(["m-2"]);
    expect(backupNames().map((f) => readRaw(`backups/${f}`))).toEqual([before]);
  });
});

describe("aynı kaynak maçı", () => {
  test("iki takımda ayrı kimliklerle bulunabilir", () => {
    expect(saveMatch(buildDownloaded("k1", { teamId: "team-1" }))).toBe("added");
    expect(saveMatch(buildDownloaded("k1", { teamId: "team-2" }))).toBe("added");
    expect(order("team-1")).toEqual(["hd-team-1-k1"]);
    expect(order("team-2")).toEqual(["hd-team-2-k1"]);
  });

  const OLD: Partial<Match> = {
    importVersion: 1,
    notes: "B savunması zayıftı",
    vodUrl: "https://video.test/1",
    vodNotes: [{ id: "n-1", tag: "retake", note: "geç kaldık", timeSec: 90 }],
    playerStats: [buildStats({ kills: 10 })],
  };
  const incoming = (importVersion: number) =>
    buildDownloaded("k1", { id: "baska-kimlik", importVersion, playerStats: [buildStats({ kills: 11 })] });

  test.each([1, 0])("çevirici sürümü yeni değilse dokunulmaz (sürüm %i)", (version) => {
    saveMatch(buildDownloaded("k1", OLD));
    const before = getMatch("hd-team-1-k1");
    expect(saveMatch(incoming(version))).toBe("duplicate");
    expect(listMatches("team-1")).toEqual([before]);
  });

  test("yeni sürüm istatistiği yeniler; not, video, sıra ve kimlik kalır", () => {
    saveMatch(buildDownloaded("k0", { date: at("17:00") }));
    saveMatch(buildDownloaded("k1", OLD));
    expect(saveMatch(incoming(2))).toBe("updated");

    const match = getMatch("hd-team-1-k1")!;
    expect(match).toMatchObject({ ...OLD, seq: 1, importVersion: 2, playerStats: [{ kills: 11 }] });
    expect(getMatch("baska-kimlik")).toBeNull();
    expect(order()).toHaveLength(2);
  });
});

describe("aynı günün sırası", () => {
  const CLOCKS = { a: "18:00", b: "19:00", c: "20:00" };
  type Key = keyof typeof CLOCKS;

  test.each(["abc", "acb", "bac", "bca", "cab", "cba"])(
    "indirilen maçlar %s sırasıyla gelse de gerçek saatle dizilir",
    (arrival) => {
      for (const key of arrival)
        saveMatch(buildDownloaded(key, { id: key, date: at(CLOCKS[key as Key]) }));
      expect(order()).toEqual(["c", "b", "a"]);
    }
  );

  test("elle girilen maç günün sonuna eklenir", () => {
    saveMatch(buildDownloaded("a", { id: "a", date: at("18:00") }));
    saveMatch(buildDownloaded("c", { id: "c", date: at("20:00") }));
    saveMatch(buildMatch({ id: "elle-1" }));
    saveMatch(buildMatch({ id: "elle-2" }));
    expect(order()).toEqual(["elle-2", "elle-1", "c", "a"]);
    // Araya giren indirilmiş maç, elle girilenlerin yerini bozmaz
    saveMatch(buildDownloaded("b", { id: "b", date: at("19:00") }));
    expect(order()).toEqual(["elle-2", "elle-1", "c", "b", "a"]);
  });

  test("günler tarihe göre sıralanır; başka takımın maçı sırayı etkilemez", () => {
    saveMatch(buildMatch({ id: "gec", date: manualIso("2026-03-15") }));
    saveMatch(buildMatch({ id: "baska", teamId: "team-2" }));
    saveMatch(buildMatch({ id: "erken", date: manualIso("2026-03-13") }));
    saveMatch(buildMatch({ id: "orta" }));
    expect(order()).toEqual(["gec", "orta", "erken"]);
    expect(getMatch("orta")!.seq).toBe(0);
  });
});

describe("maçı günün içinde taşıma", () => {
  /** Eskiden yeniye: m1, m2, m3. */
  const seedDay = () => ["m1", "m2", "m3"].forEach((id) => saveMatch(buildMatch({ id })));

  test.each([
    ["m1", "later", "moved", ["m3", "m1", "m2"]],
    ["m3", "earlier", "moved", ["m2", "m3", "m1"]],
    ["m2", "later", "moved", ["m2", "m3", "m1"]],
    ["m2", "earlier", "moved", ["m3", "m1", "m2"]],
    ["m3", "later", "edge", ["m3", "m2", "m1"]],
    ["m1", "earlier", "edge", ["m3", "m2", "m1"]],
    ["yok", "later", "missing", ["m3", "m2", "m1"]],
  ] as const)("%s, %s → %s", (id, direction, outcome, expected) => {
    seedDay();
    expect(moveMatch(id, direction)).toBe(outcome);
    expect(order()).toEqual(expected);
  });

  test("komşu günün maçıyla yer değiştirmez", () => {
    saveMatch(buildMatch({ id: "bugun" }));
    saveMatch(buildMatch({ id: "yarin", date: manualIso("2026-03-15") }));
    expect(moveMatch("bugun", "later")).toBe("edge");
    expect(order()).toEqual(["yarin", "bugun"]);
  });

  test("sıra numarası olmayan (eski sürümden gelen) maçlarda da çalışır", () => {
    seedDb({
      matches: [
        buildDownloaded("b", { id: "b", date: at("19:00") }),
        buildDownloaded("a", { id: "a", date: at("18:00") }),
        buildDownloaded("c", { id: "c", date: at("20:00") }),
      ],
    });
    expect(order()).toEqual(["c", "b", "a"]);
    expect(moveMatch("a", "later")).toBe("moved");
    expect(order()).toEqual(["c", "a", "b"]);
  });
});

describe("maçı değiştirme ve silme", () => {
  test("günü değişen maç yeni günün sonuna geçer", () => {
    saveMatch(buildMatch({ id: "m1", date: manualIso("2026-03-13") }));
    saveMatch(buildMatch({ id: "m2" }));
    saveMatch(buildMatch({ id: "m3" }));
    updateMatch("m1", (m) => (m.date = manualIso(DAY)));
    expect(order()).toEqual(["m1", "m3", "m2"]);
  });

  test("gün aynı kalırsa sıra korunur", () => {
    ["m1", "m2"].forEach((id) => saveMatch(buildMatch({ id })));
    expect(updateMatch("m1", (m) => (m.map = "Bind"))?.map).toBe("Bind");
    expect(order()).toEqual(["m2", "m1"]);
  });

  test("olmayan maç: güncelleme null, silme false döner", () => {
    expect(updateMatch("yok", () => {})).toBeNull();
    expect(deleteMatch("yok")).toBe(false);
  });

  test("silinen indirilmiş maç hatırlanır, elle girilen hatırlanmaz", () => {
    saveTeam(buildTeam());
    saveTeam(buildTeam({ id: "team-2" }));
    saveMatch(buildDownloaded("k1"));
    saveMatch(buildDownloaded("k2"));
    saveMatch(buildMatch({ id: "elle" }));
    for (const id of ["elle", "hd-team-1-k1", "hd-team-1-k2"]) expect(deleteMatch(id)).toBe(true);
    expect(order()).toEqual([]);
    expect(getTeam("team-1")!.ignoredMatches).toEqual(["k1", "k2"]);
    expect(getTeam("team-2")!.ignoredMatches).toBeUndefined();
  });
});

test("eski sürümün dosyası ilk değişiklikten önce olduğu gibi yedeklenir", () => {
  const original = JSON.stringify({ teams: [buildTeam()], matches: [] });
  writeRaw("db.json", original);
  saveTeam(buildTeam({ id: "t2" }));
  expect(backupNames().map((name) => readRaw(`backups/${name}`))).toEqual([original]);
  saveTeam(buildTeam({ id: "t3" }));
  expect(backupNames()).toHaveLength(1);
});

test("dosyanın başındaki BOM işareti okumayı bozmaz", () => {
  writeRaw("db.json", `\uFEFF${JSON.stringify({ version: 2, teams: [buildTeam()], matches: [] })}`);
  expect(readDb().teams).toHaveLength(1);
});
