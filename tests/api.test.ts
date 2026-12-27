import { afterEach, describe, expect, test, vi } from "vitest";
import * as data from "@/app/api/data/route";
import * as demo from "@/app/api/demo/route";
import * as matchMove from "@/app/api/matches/[id]/move/route";
import * as matchNotes from "@/app/api/matches/[id]/notes/route";
import * as matchById from "@/app/api/matches/[id]/route";
import * as matches from "@/app/api/matches/route";
import * as opponents from "@/app/api/opponents/route";
import * as opponentSync from "@/app/api/opponents/sync/route";
import * as settings from "@/app/api/settings/route";
import * as teamActivate from "@/app/api/teams/[id]/activate/route";
import * as teamIgnored from "@/app/api/teams/[id]/ignored/route";
import * as teamById from "@/app/api/teams/[id]/route";
import * as playerSync from "@/app/api/teams/[id]/sync-player/route";
import * as teamSync from "@/app/api/teams/[id]/sync/route";
import * as teams from "@/app/api/teams/route";
import type { Match } from "@/lib/domain/types";
import { route } from "@/lib/server/http";
import { readSettings, updateSettings } from "@/lib/server/settings";
import { getMatch, getTeam, listMatches, listOpponents, readDb, saveMatch, saveTeam } from "@/lib/server/store";
import {
  buildDownloaded,
  buildMatch,
  buildPlayer,
  buildStats,
  buildTeam,
  localIso,
  manualIso,
} from "./helpers/server-builders";
import { remoteMatch, THEM, US } from "./helpers/server-remote";
import { call, callRaw } from "./helpers/server-requests";
import { backupNames, readRaw, seedDb, isolateStorage, writeRaw } from "./helpers/server-storage";

isolateStorage();
afterEach(() => void vi.unstubAllGlobals());

const DORUK = buildPlayer();
const LODOS = buildPlayer({ id: "pl-2", name: "Lodos", role: "controller" });
const seedTeam = () => saveTeam(buildTeam({ players: [DORUK, LODOS] }));

// Maç formunun gönderdiği gövde
const FORM = {
  teamId: "team-1",
  date: "2026-03-14",
  map: "Bind",
  opponent: "Batı Ekibi",
  matchType: "scrim",
  roundsWon: "5",
  roundsLost: "13",
};
const ROW = { playerId: "pl-1", name: "Doruk", kills: "9", deaths: "15", assists: "3" };

describe("ortak davranış", () => {
  test.each([
    ["maç ekleme", () => call(matches.POST, { body: "{bozuk" })],
    ["maç düzenleme", () => call(matchById.PUT, { id: "m-1", body: "{bozuk" })],
    ["maç notu", () => call(matchById.PATCH, { id: "m-1", body: "{bozuk" })],
    ["video notu", () => call(matchNotes.POST, { id: "m-1", body: "{bozuk" })],
    ["sıra değiştirme", () => call(matchMove.POST, { id: "m-1", body: "{bozuk" })],
    ["rakip ekleme", () => call(opponents.POST, { body: "{bozuk" })],
    ["rakip indirme", () => call(opponentSync.POST, { body: "{bozuk" })],
    ["ayarlar", () => call(settings.PUT, { body: "{bozuk" })],
    ["takım ekleme", () => call(teams.POST, { body: "{bozuk" })],
    ["takım düzenleme", () => call(teamById.PUT, { id: "team-1", body: "{bozuk" })],
    ["oyuncu taraması", () => call(playerSync.POST, { id: "team-1", body: "{bozuk" })],
    ["yedek yükleme", () => call(data.PUT, { body: "{bozuk" })],
    ["gövdesiz istek", () => call(matches.POST)],
  ])("%s: bozuk JSON 400 döner", async (_name, send) => {
    const { status, body } = await send();
    expect(status).toBe(400);
    expect(body).toEqual({ ok: false, error: expect.any(String) });
  });

  const id = "yok";
  test.each([
    ["maç ekleme", () => call(matches.POST, { body: { ...FORM, teamId: id } })],
    ["maç düzenleme", () => call(matchById.PUT, { id, body: FORM })],
    ["maç notu", () => call(matchById.PATCH, { id, body: { notes: "x" } })],
    ["maç silme", () => call(matchById.DELETE, { id })],
    ["sıra değiştirme", () => call(matchMove.POST, { id, body: { direction: "later" } })],
    ["video notu ekleme", () => call(matchNotes.POST, { id, body: { tag: "retake", note: "x" } })],
    ["video notu silme", () => call(matchNotes.DELETE, { id, query: "?noteId=n" })],
    ["takım düzenleme", () => call(teamById.PUT, { id, body: { name: "x" } })],
    ["takım silme", () => call(teamById.DELETE, { id })],
    ["takım seçme", () => call(teamActivate.POST, { id })],
    ["silinenleri geri alma", () => call(teamIgnored.DELETE, { id })],
    ["maç indirme", () => call(teamSync.POST, { id })],
    ["oyuncu taraması", () => call(playerSync.POST, { id, body: { riotId: "Doruk#K1" } })],
  ])("%s: olmayan kayıt 404 döner", async (_name, send) => {
    const { status, body } = await send();
    expect(status).toBe(404);
    expect(body).toEqual({ ok: false, error: expect.stringMatching(/bulunamadı\.$/) });
  });

  test("bozuk veri dosyası anlaşılır hata verir ve ezilmez", async () => {
    writeRaw("db.json", "{bozuk");
    for (const reply of [await call(data.GET), await call(opponents.POST, { body: { name: "Güney" } })]) {
      expect(reply.status).toBe(500);
      expect(reply.body.error).toMatch(/Veri dosyası okunamadı/);
    }
    expect(readRaw("db.json")).toBe("{bozuk");
  });

  test("beklenmeyen hatanın ayrıntısı kullanıcıya gitmez", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = route(async () => {
      throw new Error("C:/gizli/yol");
    });
    const { status, body } = await call(broken);
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain("gizli");
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

describe("maç ekleme", () => {
  test("elle girilen maç kaydedilir", async () => {
    seedTeam();
    const blank = { playerId: "pl-2", kills: "", deaths: "", assists: "" };
    const { status, body } = await call(matches.POST, { body: { ...FORM, playerStats: [ROW, blank] } });
    expect(status).toBe(200);
    const match = getMatch(body.id as string)!;
    expect(match).toMatchObject({
      source: "manual",
      date: manualIso("2026-03-14"),
      map: "Bind",
      result: "loss",
      playerStats: [{ playerId: "pl-1", kills: 9, deaths: 15, assists: 3 }],
    });
    expect(match.playerStats).toHaveLength(1);
  });

  test("kural hatası 400 ve ileti döner, kayıt açılmaz", async () => {
    seedTeam();
    const reply = await call(matches.POST, { body: { ...FORM, roundsWon: "" } });
    expect(reply).toEqual({ status: 400, body: { ok: false, error: "Skoru girin." } });
    expect(readDb().matches).toEqual([]);
  });

  test("kadroda olmayan oyuncu kabul edilmez", async () => {
    seedTeam();
    const body = { ...FORM, playerStats: [{ ...ROW, playerId: "silinmis" }] };
    expect((await call(matches.POST, { body })).status).toBe(400);
    expect(readDb().matches).toEqual([]);
  });
});

describe("maç düzenleme", () => {
  const HIDDEN: Partial<Match> = {
    season: "e11a2",
    opponentTag: "GNY",
    startedSide: "attack",
    vodUrl: "https://video.test/1",
    vodNotes: [{ id: "n-1", tag: "retake", note: "geç kaldık", timeSec: 90 }],
  };
  const FORMER = buildStats({ playerId: "pl-eski", kills: 20 });

  test("formda görünmeyen alanlar ve eski oyuncuların satırları korunur", async () => {
    seedTeam();
    const multikills = { k3: 2, k4: 0, k5: 0 };
    const doruk = buildStats({ acs: 210, tradeKills: 3, multikills });
    saveMatch(buildMatch({ ...HIDDEN, notes: "eski not", playerStats: [doruk, FORMER] }));

    const body = { ...FORM, notes: "", playerStats: [{ ...ROW, acs: "" }] };
    expect(await call(matchById.PUT, { id: "m-1", body })).toMatchObject({ status: 200 });

    const match = getMatch("m-1")!;
    expect(match).toMatchObject({
      ...HIDDEN,
      source: "manual",
      seq: 0,
      map: "Bind",
      opponent: "Batı Ekibi",
      roundsWon: 5,
      roundsLost: 13,
      result: "loss",
    });
    expect(match.notes).toBeUndefined();
    expect(match.playerStats).toEqual([
      { playerId: "pl-1", kills: 9, deaths: 15, assists: 3, tradeKills: 3, multikills },
      FORMER,
    ]);
  });

  test("formda boşaltılan oyuncu maçtan çıkar", async () => {
    seedTeam();
    saveMatch(buildMatch({ playerStats: [buildStats(), buildStats({ playerId: "pl-2" })] }));
    const blank = { playerId: "pl-1", kills: "", deaths: "", assists: "" };
    await call(matchById.PUT, { id: "m-1", body: { ...FORM, playerStats: [blank] } });
    expect(getMatch("m-1")!.playerStats.map((s) => s.playerId)).toEqual(["pl-2"]);
  });

  test("gün değişmediyse maçın saati korunur, değiştiyse yeni güne geçer", async () => {
    seedTeam();
    const date = localIso("2026-03-14", "18:00");
    saveMatch(buildDownloaded("k1", { id: "m-1", date }));
    await call(matchById.PUT, { id: "m-1", body: FORM });
    expect(getMatch("m-1")!.date).toBe(date);
    await call(matchById.PUT, { id: "m-1", body: { ...FORM, date: "2026-03-20" } });
    expect(getMatch("m-1")!.date).toBe(manualIso("2026-03-20"));
  });

  test("round dökümü olan maç düzenlenemez", async () => {
    seedTeam();
    saveMatch(buildMatch({ rounds: [{ number: 1, won: true, side: "attack" }] }));
    const before = getMatch("m-1");
    expect((await call(matchById.PUT, { id: "m-1", body: FORM })).status).toBe(409);
    expect(getMatch("m-1")).toEqual(before);
  });

  test("maç başka takımın formundan düzenlenemez", async () => {
    saveMatch(buildMatch());
    const body = { ...FORM, teamId: "team-2" };
    expect((await call(matchById.PUT, { id: "m-1", body })).status).toBe(404);
  });

  test("kadroda da maçta da olmayan oyuncu kabul edilmez", async () => {
    seedTeam();
    saveMatch(buildMatch());
    const body = { ...FORM, playerStats: [{ ...ROW, playerId: "silinmis" }] };
    expect((await call(matchById.PUT, { id: "m-1", body })).status).toBe(400);
  });
});

describe("maç sayfası", () => {
  test("not ve video ayrı ayrı değişir, boş değer siler", async () => {
    saveMatch(buildMatch({ notes: "ilk", vodUrl: "https://video.test/1" }));
    const patch = (body: unknown) => call(matchById.PATCH, { id: "m-1", body });

    await patch({ notes: "ikinci" });
    expect(getMatch("m-1")).toMatchObject({ notes: "ikinci", vodUrl: "https://video.test/1" });
    await patch({ vodUrl: "video.test/2" });
    expect(getMatch("m-1")).toMatchObject({ notes: "ikinci", vodUrl: "https://video.test/2" });
    await patch({ vodUrl: "" });
    expect(getMatch("m-1")!.vodUrl).toBeUndefined();
    expect((await patch({ vodUrl: "javascript:alert(1)" })).status).toBe(400);
    expect(getMatch("m-1")).toMatchObject({ notes: "ikinci" });
  });

  test("video notları zamana göre dizilir, zamansızlar round'a göre sona kalır", async () => {
    saveMatch(buildMatch());
    const add = (note: string, over = {}) =>
      call(matchNotes.POST, { id: "m-1", body: { tag: "retake", note, ...over } });
    await add("hiçbiri");
    await add("round 9", { roundNo: "9" });
    await add("2:00", { time: "2:00" });
    await add("round 3", { roundNo: "3" });
    const { body } = await add("1:30", { time: "1:30" });
    expect(body.note).toMatchObject({ note: "1:30", timeSec: 90, tag: "retake" });

    const notes = () => getMatch("m-1")!.vodNotes!;
    expect(notes().map((n) => n.note)).toEqual(["1:30", "2:00", "round 3", "round 9", "hiçbiri"]);

    await call(matchNotes.DELETE, { id: "m-1", query: `?noteId=${notes()[1].id}` });
    expect(notes().map((n) => n.note)).toEqual(["1:30", "round 3", "round 9", "hiçbiri"]);
  });

  test("aşırı büyük not zamanı veri dosyasını okunamaz yapmaz", async () => {
    saveMatch(buildMatch());
    await call(matchNotes.POST, { id: "m-1", body: { tag: "retake", note: "x", time: "20000:00" } });
    expect(readDb().matches).toHaveLength(1);
  });

  test("sıra değiştirme; günün sınırında 409", async () => {
    ["m-1", "m-2"].forEach((id) => saveMatch(buildMatch({ id })));
    const move = (direction: string) => call(matchMove.POST, { id: "m-1", body: { direction } });
    expect((await move("later")).status).toBe(200);
    expect(listMatches("team-1").map((m) => m.id)).toEqual(["m-1", "m-2"]);
    expect((await move("later")).status).toBe(409);
    expect((await move("yana")).status).toBe(400);
  });

  test("silinen maçlar hatırlanır, liste istenince boşaltılır", async () => {
    seedTeam();
    saveMatch(buildDownloaded("k1"));
    expect((await call(matchById.DELETE, { id: "hd-team-1-k1" })).status).toBe(200);
    expect(getTeam("team-1")!.ignoredMatches).toEqual(["k1"]);
    expect((await call(teamIgnored.DELETE, { id: "team-1" })).status).toBe(200);
    expect(getTeam("team-1")!.ignoredMatches).toBeUndefined();
  });
});

describe("takımlar", () => {
  test("yeni takım eklenir ve etkin takım olur", async () => {
    const res = await callRaw(teams.POST, { body: { name: "Kuzey Ekibi", players: [{ name: "Doruk", role: "flex" }] } });
    const { id } = (await res.json()) as { id: string };
    expect(getTeam(id)).toMatchObject({ name: "Kuzey Ekibi", kind: "own", players: [{ name: "Doruk" }] });
    expect(res.headers.get("set-cookie")).toContain(`premier-active-team=${id}`);
  });

  test("düzenleme formda olmayan bilgiyi korur", async () => {
    saveTeam(buildTeam({ ignoredMatches: ["k1"], players: [{ ...DORUK, puuid: "u1" }, LODOS] }));
    const row = { id: "pl-1", name: "Doruk", role: "duelist" };
    const body = { name: "Yeni Ad", players: [row], removedPlayerIds: ["pl-2"] };
    expect((await call(teamById.PUT, { id: "team-1", body })).status).toBe(200);
    expect(getTeam("team-1")).toMatchObject({ name: "Yeni Ad", ignoredMatches: ["k1"] });
    expect(getTeam("team-1")!.players).toMatchObject([{ id: "pl-1", puuid: "u1" }]);
  });

  test("silinen takımın maçları da gider, yedeği kalır", async () => {
    seedTeam();
    saveMatch(buildMatch());
    expect((await call(teamById.DELETE, { id: "team-1" })).status).toBe(200);
    expect(readDb()).toMatchObject({ teams: [], matches: [] });
    expect(backupNames()).toHaveLength(1);
  });

  test("yalnızca kendi takımı etkin yapılabilir", async () => {
    seedTeam();
    saveTeam(buildTeam({ id: "opp-1", kind: "opponent" }));
    const res = await callRaw(teamActivate.POST, { id: "team-1" });
    expect(res.headers.get("set-cookie")).toContain("premier-active-team=team-1");
    expect((await call(teamActivate.POST, { id: "opp-1" })).status).toBe(404);
  });

  test("rakip boş kadroyla eklenir", async () => {
    const { body } = await call(opponents.POST, { body: { name: "Güney Ekibi", tag: "#GNY" } });
    expect(listOpponents()).toEqual([
      { id: body.id, kind: "opponent", name: "Güney Ekibi", tag: "GNY", players: [] },
    ]);
  });
});

describe("maç indirme uçları", () => {
  /** HenrikDev'in sahte yanıtları: adresin içinde geçen parça → durum ve veri. */
  const stubNetwork = (answers: Record<string, [status: number, data?: unknown]>) => {
    updateSettings({ apiKey: "HDEV-uydurma" });
    vi.stubGlobal("fetch", async (url: string) => {
      const key = Object.keys(answers).find((part) => url.includes(part));
      const [status, body] = key ? answers[key] : [404];
      return Response.json({ data: body }, { status });
    });
  };
  const SEARCH = (team: typeof US): [number, unknown] => [200, [{ ...team, affinity: "eu", division: 9 }]];
  const HISTORY: [number, unknown] = [200, { league_matches: [{ id: "k1" }] }];
  const syncOpponent = () => call(opponentSync.POST, { body: { name: "güney ekibi" } });

  test("anahtar yoksa ne yapılacağı yazılır", async () => {
    seedTeam();
    const { status, body } = await call(teamSync.POST, { id: "team-1" });
    expect(status).toBe(409);
    expect(body.error).toMatch(/Ayarlar/);
    expect((await syncOpponent()).status).toBe(409);
  });

  test("takımın maçları iner, Premier kimliği ve kümesi kaydedilir", async () => {
    seedTeam();
    stubNetwork({ "/premier/search": SEARCH(US), "/history": HISTORY, "/v4/match/": [200, remoteMatch("k1")] });
    const { status, body } = await call(teamSync.POST, { id: "team-1" });
    expect(status).toBe(200);
    expect(body.report).toMatchObject({ added: 1, remaining: 0 });
    expect(getTeam("team-1")).toMatchObject({ premierName: US.name, premierTag: US.tag, division: 9 });
  });

  test("rakip bir kez eklenir, ikinci indirme aynı kaydı kullanır", async () => {
    const match = remoteMatch("k1", { us: THEM, them: US });
    stubNetwork({ "/premier/search": SEARCH(THEM), "/history": HISTORY, "/v4/match/": [200, match] });
    const first = await syncOpponent();
    const second = await syncOpponent();
    expect(first.body.report).toMatchObject({ added: 1 });
    expect(second.body).toMatchObject({ id: first.body.id, report: { added: 0, alreadySaved: 1 } });
    expect(listOpponents()).toHaveLength(1);
  });

  test("hiç maç inmeden hata olursa boş rakip kalmaz", async () => {
    stubNetwork({ "/premier/search": SEARCH(THEM), "/history": [500] });
    expect((await syncOpponent()).status).toBe(502);
    expect(listOpponents()).toEqual([]);
  });

  test("bulunamayan takım 422, dolan istek sınırı 429 döner", async () => {
    stubNetwork({ "/premier/search": [200, []] });
    expect((await syncOpponent()).status).toBe(422);
    stubNetwork({ "/premier/search": [429] });
    expect((await syncOpponent()).status).toBe(429);
  });

  test("Riot ID biçimi denetlenir", async () => {
    seedTeam();
    const reply = await call(playerSync.POST, { id: "team-1", body: { riotId: "Doruk" } });
    expect(reply.status).toBe(400);
    expect(reply.body.error).toMatch(/ad#etiket/);
  });
});

describe("ayarlar", () => {
  test("kaydedilir, yanıtta anahtar geri gönderilmez", async () => {
    const reply = await call(settings.PUT, { body: { apiKey: "HDEV-uydurma", region: "ap" } });
    expect(reply).toEqual({ status: 200, body: { ok: true } });
    await call(settings.PUT, { body: { apiKey: "", mapPool: ["Bind"] } });
    expect(readSettings()).toMatchObject({ apiKey: "HDEV-uydurma", region: "ap", mapPool: ["Bind"] });
    expect((await call(settings.PUT, { body: { region: "mars" } })).status).toBe(400);
  });
});

describe("yedek", () => {
  const seedAll = () => {
    seedTeam();
    saveMatch(buildMatch({ notes: "iyi maç" }));
  };

  test("dışa aktarılan dosyada API anahtarı bulunmaz", async () => {
    seedAll();
    updateSettings({ apiKey: "HDEV-kayitli" });
    process.env.HENRIKDEV_API_KEY = "HDEV-ortam";
    const res = await callRaw(data.GET);
    const text = await res.text();
    expect(text).not.toMatch(/HDEV|apiKey/i);
    expect(res.headers.get("content-disposition")).toMatch(/premier-lab-yedek-\d{4}-\d\d-\d\d\.json/);
    expect(JSON.parse(text)).toEqual(readDb());
  });

  test("dışa aktarılan dosya geri yüklenince veri aynıdır", async () => {
    seedAll();
    const before = readDb();
    const text = await (await callRaw(data.GET)).text();
    const { body } = await call(data.DELETE);
    expect(readDb().teams).toEqual([]);
    expect(backupNames()).toEqual([body.backup]);

    expect(await call(data.PUT, { body: text })).toEqual({
      status: 200,
      body: { ok: true, teams: 1, matches: 1 },
    });
    expect(readDb()).toEqual(before);
  });

  test("silme ayarlara dokunmaz; veri yoksa yedek adı null'dır", async () => {
    updateSettings({ apiKey: "HDEV-kayitli" });
    expect(await call(data.DELETE)).toEqual({ status: 200, body: { ok: true, backup: null } });
    expect(readSettings().apiKey).toBe("HDEV-kayitli");
  });

  test.each([
    ["JSON değil", "{bozuk"],
    ["boş nesne", {}],
    ["başka bir dosya", { name: "premier-lab", version: "1.0.0" }],
    ["bozuk maç", { teams: [buildTeam()], matches: [{ ...buildMatch(), roundsWon: "x" }] }],
    ["aynı takım iki kez", { teams: [buildTeam(), buildTeam()], matches: [] }],
    ["aynı maç iki kez", { teams: [buildTeam()], matches: [buildMatch(), buildMatch()] }],
    ["takımı olmayan maç", { teams: [], matches: [buildMatch()] }],
  ])("geçersiz dosya reddedilir, mevcut veri kalır: %s", async (_name, body) => {
    seedAll();
    const before = readRaw("db.json");
    expect((await call(data.PUT, { body })).status).toBe(400);
    expect(readRaw("db.json")).toBe(before);
    expect(backupNames()).toEqual([]);
  });

  test("geri yükleme bozuk veri dosyasını kurtarır ve onu da yedekler", async () => {
    writeRaw("db.json", "{bozuk");
    expect((await call(data.PUT, { body: { teams: [buildTeam()], matches: [] } })).status).toBe(200);
    expect(readDb().teams).toHaveLength(1);
    expect(backupNames().map((f) => readRaw(`backups/${f}`))).toEqual(["{bozuk"]);
  });
});

describe("örnek takım", () => {
  test("eklenip silinmesi kendi verinize dokunmaz", async () => {
    seedDb({ teams: [buildTeam()], matches: [buildMatch()] });
    const own = readDb();

    await call(demo.POST);
    const once = readDb();
    expect(once.teams.length).toBeGreaterThan(own.teams.length);
    expect(once.matches.length).toBeGreaterThan(own.matches.length);
    expect(getMatch("m-1")).toEqual(own.matches[0]);

    await call(demo.POST);
    expect(readDb().teams).toHaveLength(once.teams.length);
    expect(readDb().matches).toHaveLength(once.matches.length);

    expect((await call(demo.DELETE)).status).toBe(200);
    expect(readDb()).toEqual(own);
  });
});
