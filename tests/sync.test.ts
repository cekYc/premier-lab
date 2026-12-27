import { beforeEach, describe, expect, test } from "vitest";
import { ApiError, type PremierTeamHit } from "@/lib/henrikdev/client";
import { IMPORT_VERSION } from "@/lib/henrikdev/parse-match";
import {
  deleteMatch,
  deleteTeam,
  getMatch,
  getTeam,
  listMatches,
  readDb,
  saveMatch,
  saveTeam,
} from "@/lib/server/store";
import { findPremierTeam, syncFromPlayer, SyncError, syncTeam } from "@/lib/server/sync";
import { buildDownloaded, buildMatch, buildPlayer, buildTeam, localIso } from "./helpers/server-builders";
import {
  FakeHenrik,
  fakeHistory,
  remoteMatch,
  SQUAD,
  THEM,
  US,
  type RemotePlayer,
} from "./helpers/server-remote";
import { isolateStorage } from "./helpers/server-storage";

isolateStorage();

const FOUND = { name: US.name, tag: US.tag, ids: [US.id!] };
const SERVER_DOWN = new ApiError("server", "HenrikDev hata döndürdü (HTTP 503).");

const on = (day: number) => localIso(`2026-03-${String(day).padStart(2, "0")}`, "18:00");
const run = (fake: FakeHenrik) => syncTeam(fake.client, "team-1", FOUND);
const scan = (fake: FakeHenrik) =>
  syncFromPlayer(fake.client, getTeam("team-1")!, SQUAD[0].name!, SQUAD[0].tag!);

const roster = () => getTeam("team-1")!.players;
const byPuuid = (puuid: string) => roster().find((p) => p.puuid === puuid);
const savedIds = () => listMatches("team-1").map((m) => m.sourceMatchId);
/** m1, m2, ... adlı maçlar; her biri ayrı günde. */
const numbered = (count: number) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`m${i + 1}`, remoteMatch(`m${i + 1}`, { date: on(i + 1) })])
  );

beforeEach(() => saveTeam(buildTeam({ premierName: US.name, premierTag: US.tag })));

describe("takım arama", () => {
  const hit = (over: Partial<PremierTeamHit> = {}): PremierTeamHit => ({
    id: "pt-1",
    name: "Kuzey Ekibi",
    tag: "KZY",
    affinity: "eu",
    ...over,
  });
  const find = (hits: PremierTeamHit[] | Error, name = "Kuzey Ekibi", tag?: string) => {
    const fake = new FakeHenrik();
    fake.hits = hits;
    return findPremierTeam(fake.client, "eu", name, tag);
  };

  test("büyük-küçük harf farkı önemsizdir, sezon kayıtları birleşir", async () => {
    const hits = [hit({ division: 8 }), hit({ id: "pt-2", tag: "kzy" }), hit()];
    expect(await find(hits, " kuzey ekibi ", "kzy")).toEqual({
      name: "Kuzey Ekibi",
      tag: "KZY",
      division: 8,
      ids: ["pt-1", "pt-2"],
    });
  });

  test("aynı adlı iki takım varsa seçim yapmaz, etiketleri yazar", async () => {
    const hits = [hit(), hit({ id: "pt-2", tag: "ABC" })];
    const error: Error = await find(hits).then(() => Promise.reject("hata bekleniyordu"), (e) => e);
    expect(error).toBeInstanceOf(SyncError);
    expect(error.message).toContain("KZY");
    expect(error.message).toContain("ABC");
    expect((await find(hits, "Kuzey Ekibi", "ABC")).ids).toEqual(["pt-2"]);
  });

  test("başka bölgenin takımı elenir, bölgesi bilinmeyen elenmez", async () => {
    await expect(find([hit({ affinity: "na" })])).rejects.toThrow(SyncError);
    expect((await find([hit({ id: "na-1", tag: "ABC", affinity: "na" }), hit()])).ids).toEqual(["pt-1"]);
    expect((await find([hit({ affinity: undefined })])).ids).toEqual(["pt-1"]);
  });

  test("birebir eşleşme yoksa benzer takımlar önerilir", async () => {
    await expect(find([hit({ name: "Kuzey Ekibi 2" })])).rejects.toThrow(/Kuzey Ekibi 2#KZY/);
    await expect(find([])).rejects.toThrow(/bulunamadı/);
    await expect(find(new ApiError("not-found", "yok"))).rejects.toThrow(SyncError);
  });

  test("anahtar ya da sunucu hatası 'takım yok' diye gösterilmez", async () => {
    await expect(find(SERVER_DOWN)).rejects.toBe(SERVER_DOWN);
  });
});

describe("maçları indirme", () => {
  test("maçlar ve kadro oluşur", async () => {
    const report = await run(fakeHistory(numbered(2)));

    expect(report).toMatchObject({ added: 2, updated: 0, alreadySaved: 0, remaining: 0, failed: [] });
    expect(report.playersAdded).toEqual(["Doruk", "Poyraz", "Lodos", "Karayel", "Meltem"]);
    expect(report.retryAfter).toBeUndefined();
    expect(roster().map((p) => [p.name, p.tag, p.role, p.agentPool])).toEqual([
      ["Doruk", "K1", "duelist", ["Jett"]],
      ["Poyraz", "K2", "initiator", ["Sova"]],
      ["Lodos", "K3", "controller", ["Omen"]],
      ["Karayel", "K4", "sentinel", ["Cypher"]],
      ["Meltem", "K5", "duelist", ["Raze"]],
    ]);

    const [match] = listMatches("team-1");
    expect(match).toMatchObject({
      source: "henrikdev",
      sourceMatchId: "m2",
      date: on(2),
      opponent: THEM.name,
      opponentTag: THEM.tag,
      roundsWon: 13,
      roundsLost: 7,
      result: "win",
      matchType: "premier",
    });
    expect(match.playerStats.map((s) => s.playerId)).toEqual(roster().map((p) => p.id));
  });

  test("ikinci çalıştırma kayıtlı maçları yeniden indirmez", async () => {
    const fake = fakeHistory(numbered(2));
    await run(fake);
    fake.calls = [];
    expect(await run(fake)).toMatchObject({ added: 0, alreadySaved: 2, remaining: 0 });
    expect(fake.downloaded).toEqual([]);
  });

  test("bir seferde en çok 10 maç iner, kalan sayısı bildirilir", async () => {
    const fake = fakeHistory(numbered(12));
    expect(await run(fake)).toMatchObject({ added: 10, remaining: 2 });
    expect(await run(fake)).toMatchObject({ added: 2, alreadySaved: 10, remaining: 0 });
  });

  test("birden fazla sezon kaydındaki ortak maç bir kez iner", async () => {
    const fake = fakeHistory(numbered(3));
    fake.history = { s1: ["m1", "m2"], s2: ["m2", "m3"] };
    const report = await syncTeam(fake.client, "team-1", { ...FOUND, ids: ["s1", "s2"] });
    expect(report.added).toBe(3);
    expect(fake.downloaded).toEqual(["m1", "m2", "m3"]);
  });

  test("silinen maç geri gelmez", async () => {
    const fake = fakeHistory(numbered(2));
    await run(fake);
    deleteMatch(listMatches("team-1").find((m) => m.sourceMatchId === "m1")!.id);
    fake.calls = [];
    expect(await run(fake)).toMatchObject({ added: 0, alreadySaved: 1, remaining: 0 });
    expect(fake.downloaded).toEqual([]);
    expect(savedIds()).toEqual(["m2"]);
  });

  test("eski çeviriciyle gelen maç yenilenir, notları kalır", async () => {
    saveMatch(buildDownloaded("m1", { importVersion: 1, date: on(1), notes: "eski not", roundsWon: 1 }));
    expect(await run(fakeHistory(numbered(1)))).toMatchObject({ added: 0, updated: 1 });
    expect(listMatches("team-1")).toHaveLength(1);
    expect(getMatch("hd-team-1-m1")).toMatchObject({
      importVersion: IMPORT_VERSION,
      notes: "eski not",
      roundsWon: 13,
    });
  });

  test("adı ve kimliği tutmayan maç kaydedilmez, kadroya oyuncu eklemez", async () => {
    const stranger = { id: "pt-x", name: "Doğu Ekibi", tag: "DGU" };
    const report = await run(fakeHistory({ m1: remoteMatch("m1", { us: stranger }) }));
    expect(report.failed).toEqual([{ id: "m1", reason: expect.stringContaining(US.name) }]);
    expect(savedIds()).toEqual([]);
    expect(roster()).toEqual([]);
  });

  test("harita adı boş gelen maç veri dosyasını bozmaz", async () => {
    await run(fakeHistory({ m1: remoteMatch("m1", { map: "" }) }));
    expect(readDb().teams).toHaveLength(1);
  });
});

describe("oyuncu eşleştirme", () => {
  const withFirst = (first: Partial<RemotePlayer>) => [{ ...SQUAD[0], ...first }, ...SQUAD.slice(1)];

  test.each([
    ["eskiden yeniye", ["eski", "yeni"]],
    ["yeniden eskiye", ["yeni", "eski"]],
  ])("adını değiştiren oyuncu çoğalmaz, son adı kalır (%s)", async (_name, arrival) => {
    const matches: Record<string, unknown> = {
      eski: remoteMatch("eski", { date: on(1) }),
      yeni: remoteMatch("yeni", { date: on(2), players: withFirst({ name: "Fırtına", tag: "F1" }) }),
    };
    await run(fakeHistory(Object.fromEntries(arrival.map((id) => [id, matches[id]]))));
    expect(roster()).toHaveLength(5);
    expect(byPuuid("u1")).toMatchObject({ name: "Fırtına", tag: "F1" });
  });

  test("takımın son maçında oynamayan oyuncunun adı kendi son maçından alınır", async () => {
    await run(fakeHistory({ m1: remoteMatch("m1", { date: on(1) }) }));
    const substitute = { puuid: "u6", name: "Yedek", tag: "K6", agent: "Sage" };
    await run(
      fakeHistory({
        m3: remoteMatch("m3", { date: on(3), players: [substitute, ...SQUAD.slice(1)] }),
        m2: remoteMatch("m2", { date: on(2), players: withFirst({ name: "Fırtına" }) }),
      })
    );
    expect(byPuuid("u1")!.name).toBe("Fırtına");
  });

  test("elle eklenmiş oyuncu ad ve etiketle eşleşir, seçilen rolü değişmez", async () => {
    const manual = buildPlayer({ id: "pl-elle", name: "doruk", tag: "k1", role: "sentinel" });
    const namesake = buildPlayer({ id: "pl-adas", name: "Poyraz", tag: "BASKA" });
    saveTeam(buildTeam({ premierName: US.name, players: [manual, namesake] }));
    const report = await run(fakeHistory(numbered(1)));

    expect(byPuuid("u1")).toMatchObject({ id: "pl-elle", role: "sentinel", agentPool: ["Jett"] });
    expect(byPuuid("u2")!.id).not.toBe("pl-adas");
    expect(report.playersAdded).toEqual(["Poyraz", "Lodos", "Karayel", "Meltem"]);
  });

  test("tahmin edilen rol, oynanan bütün maçlardaki çoğunluğa göre yenilenir", async () => {
    const agents = ["Jett", "Cypher", "Killjoy"];
    const matches = agents.map((agent, i) => [
      `m${i}`,
      remoteMatch(`m${i}`, { date: on(i + 1), players: withFirst({ agent }) }),
    ]);
    await run(fakeHistory(Object.fromEntries(matches)));
    expect(byPuuid("u1")).toMatchObject({ role: "sentinel", roleGuessed: true, agentPool: agents });
  });

  test("boş gelen ad ayrıca sorulur, tanınan oyuncu için yeniden sorulmaz", async () => {
    const players = withFirst({ name: "", tag: "" });
    const fake = fakeHistory({
      m1: remoteMatch("m1", { date: on(1), players }),
      m2: remoteMatch("m2", { date: on(2), players }),
    });
    fake.accounts = { u1: { name: "Doruk", tag: "K1" } };
    await run(fake);
    expect(byPuuid("u1")).toMatchObject({ name: "Doruk", tag: "K1" });
    expect(fake.calls.filter((c) => c.startsWith("account:"))).toEqual(["account:u1"]);
  });

  test("adı hiç bulunamayan oyuncu yine de kadroya girer", async () => {
    const report = await run(fakeHistory({ m1: remoteMatch("m1", { players: withFirst({ name: "" }) }) }));
    expect(report.added).toBe(1);
    expect(byPuuid("u1")!.name).toBe("Oyuncu 1");
  });
});

describe("hatalar", () => {
  test("istek sınırı çalışmayı durdurur; inenler kalır, kalan ve bekleme bildirilir", async () => {
    const fake = fakeHistory({ ...numbered(4), m2: new ApiError("rate-limit", "sınır", 42) });
    expect(await run(fake)).toMatchObject({ added: 1, remaining: 3, retryAfter: 42, failed: [] });
    expect(fake.downloaded).toEqual(["m1", "m2"]);
    expect(savedIds()).toEqual(["m1"]);
    expect(getTeam("team-1")!.failedMatches).toBeUndefined();
  });

  test("ad sorarken dolan sınır yarım maç bırakmaz", async () => {
    const nameless = SQUAD.map((p) => ({ ...p, name: "" }));
    const fake = fakeHistory({ m1: remoteMatch("m1", { players: nameless }) });
    fake.accounts = { u1: { name: "Doruk" }, u2: new ApiError("rate-limit", "sınır", 30) };
    expect(await run(fake)).toMatchObject({ added: 0, remaining: 1, retryAfter: 30 });
    expect(savedIds()).toEqual([]);
    expect(roster()).toEqual([]);
  });

  test("geçersiz anahtar hata olarak iletilir", async () => {
    const auth = new ApiError("auth", "anahtar");
    await expect(run(fakeHistory({ m1: auth }))).rejects.toBe(auth);
  });

  test("bozuk maçlar diğerlerini durdurmaz", async () => {
    const report = await run(
      fakeHistory({
        bozuk: { metadata: null },
        kayip: new ApiError("not-found", "yok"),
        skorsuz: { ...(remoteMatch("skorsuz") as object), teams: [] },
        saglam: remoteMatch("saglam"),
      })
    );
    expect(report).toMatchObject({ added: 1, remaining: 0 });
    expect(report.failed.map((f) => f.id)).toEqual(["bozuk", "kayip", "skorsuz"]);
    expect(report.failed.every((f) => f.reason.length > 0)).toBe(true);
    expect(savedIds()).toEqual(["saglam"]);
  });

  test("hata veren maç sıranın sonuna geçer, üç denemeden sonra bırakılır", async () => {
    const fake = fakeHistory({ ...numbered(11), m1: { bozuk: true } });
    const rounds: string[][] = [];
    for (let i = 0; i < 4; i++) {
      fake.calls = [];
      await run(fake);
      rounds.push(fake.downloaded);
    }
    expect(rounds[0]).toHaveLength(10);
    expect(rounds.slice(1)).toEqual([["m11", "m1"], ["m1"], []]);
    expect(savedIds()).toHaveLength(10);
  });

  test("geçici kesintiden sonra maç yeniden indirilebilir", async () => {
    const fake = fakeHistory({ m1: SERVER_DOWN });
    for (let i = 0; i < 3; i++) await run(fake);
    fake.matches.m1 = remoteMatch("m1");
    expect((await run(fake)).added).toBe(1);
  });
});

describe("eşzamanlılık", () => {
  test("aynı anda başlatılan iki senkron tek çalıştırmayı paylaşır", async () => {
    const fake = fakeHistory(numbered(2));
    const [first, second] = await Promise.all([run(fake), run(fake)]);
    expect(second).toBe(first);
    expect(fake.calls).toEqual([`history:${US.id}`, "match:m1", "match:m2"]);
    // Bitince yenisi başlatılabilir
    expect(await run(fake)).toMatchObject({ alreadySaved: 2 });
  });

  test("hata veren çalıştırma sonrakini engellemez", async () => {
    const broken = new FakeHenrik();
    broken.teamMatchIds = () => Promise.reject(new ApiError("server", "HTTP 503"));
    await expect(run(broken)).rejects.toThrow(ApiError);
    expect((await run(fakeHistory(numbered(1)))).added).toBe(1);
  });

  test("farklı takımların senkronu birbirine bağlanmaz", async () => {
    saveTeam(buildTeam({ id: "opp-1", kind: "opponent" }));
    const fake = fakeHistory(numbered(1));
    const reports = await Promise.all([run(fake), syncTeam(fake.client, "opp-1", FOUND)]);
    expect(reports.map((r) => r.added)).toEqual([1, 1]);
    expect(listMatches("opp-1")).toHaveLength(1);
  });

  test("senkron sırasında silinen takımın maçı geri yazılmaz", async () => {
    const fake = fakeHistory({
      m1: () => {
        deleteTeam("team-1");
        return remoteMatch("m1");
      },
    });
    await expect(run(fake)).rejects.toThrow(SyncError);
    expect(readDb()).toMatchObject({ teams: [], matches: [] });
  });
});

describe("oyuncu geçmişinden tarama", () => {
  const EAST = { id: "pt-dogu", name: "Doğu Ekibi", tag: "DGU" };
  const scanning = (matches: Record<string, unknown>) => {
    const fake = fakeHistory(matches);
    fake.pages = [Object.keys(matches)];
    return fake;
  };

  test("bizim maçlar iner, başka takımınkiler sayılır ve bir daha indirilmez", async () => {
    const fake = scanning({
      m1: remoteMatch("m1", { date: on(1) }),
      d1: remoteMatch("d1", { us: EAST }),
      d2: remoteMatch("d2", { us: EAST }),
    });
    expect(await scan(fake)).toMatchObject({
      added: 1,
      failed: [],
      otherTeams: [{ name: "Doğu Ekibi#DGU", matches: 2 }],
    });
    expect(getTeam("team-1")!.scanCache).toEqual(["d1", "d2"]);

    fake.calls = [];
    expect(await scan(fake)).toMatchObject({ added: 0, alreadySaved: 1, otherTeams: [] });
    expect(fake.downloaded).toEqual([]);
  });

  test("oyuncu bize karşı oynadıysa da maç bizimdir", async () => {
    const fake = scanning({ m1: remoteMatch("m1", { us: EAST, them: US }) });
    expect(await scan(fake)).toMatchObject({ added: 1, otherTeams: [] });
    expect(listMatches("team-1")[0]).toMatchObject({ result: "loss", opponent: EAST.name });
  });

  test("boş sayfaya kadar okunur, tekrar eden maç bir kez iner", async () => {
    const fake = fakeHistory(numbered(3));
    fake.pages = [["m1", "m2"], ["m2", "m3"], [], ["m1"]];
    expect((await scan(fake)).added).toBe(3);
    expect(fake.calls.filter((c) => c.startsWith("page:"))).toEqual(["page:1", "page:2", "page:3"]);
  });

  test("sonraki sayfa alınamazsa eldekiler iner", async () => {
    const fake = fakeHistory(numbered(1));
    fake.pages = [["m1"], SERVER_DOWN];
    expect((await scan(fake)).added).toBe(1);
  });

  test("ilk sayfadaki hata 'maç yok' diye gösterilmez", async () => {
    const fake = new FakeHenrik();
    fake.pages = [SERVER_DOWN];
    await expect(scan(fake)).rejects.toBe(SERVER_DOWN);
    fake.pages = [new ApiError("not-found", "yok")];
    await expect(scan(fake)).rejects.toThrow(/"Doruk#K1" bulunamadı/);
    fake.pages = [[]];
    await expect(scan(fake)).rejects.toThrow(/kayıtlı Premier maçı yok/);
  });

  test("sonraki sayfada dolan istek sınırı bildirilir", async () => {
    const fake = fakeHistory(numbered(1));
    fake.pages = [["m1"]];
    await scan(fake);
    fake.pages = [["m1"], new ApiError("rate-limit", "sınır", 30)];
    expect((await scan(fake)).retryAfter).toBe(30);
  });

  test("aynı adı taşıyan, etiketi farklı takımın maçı bizim sayılmaz", async () => {
    const namesake = { id: "pt-adas", name: US.name, tag: "ADS" };
    const report = await scan(scanning({ m1: remoteMatch("m1", { us: namesake }) }));
    expect(report.added).toBe(0);
  });
});

test("elle girilmiş maçlar senkrondan etkilenmez", async () => {
  const manual = buildMatch({ id: "elle", notes: "deneme maçı" });
  saveMatch(manual);
  await run(fakeHistory(numbered(1)));
  expect(getMatch("elle")).toMatchObject({ ...manual, seq: 0 });
  expect(listMatches("team-1")).toHaveLength(2);
});
