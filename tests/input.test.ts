import { describe, expect, test } from "vitest";
import type { z } from "zod";
import {
  matchInput,
  matchPatch,
  noteInput,
  opponentInput,
  riotIdInput,
  settingsInput,
  teamInput,
} from "@/lib/server/input";

/** İlk hata iletisi; girdi geçerliyse null. */
function errorOf(schema: z.ZodType, value: unknown): string | null {
  const result = schema.safeParse(value);
  return result.success ? null : result.error.issues[0].message;
}

/** Zod'un çevrilmemiş (İngilizce) iletileri kullanıcıya gösterilmemeli. */
const ENGLISH = /invalid|expected|too (big|small)/i;

// Formun gönderdiği gibi: bütün sayılar metin.
const FORM = {
  teamId: "team-1",
  date: "2026-03-14",
  map: "Ascent",
  opponent: "Güney Ekibi",
  matchType: "premier",
  roundsWon: "13",
  roundsLost: "7",
};
const ROW = { playerId: "pl-1", name: "Doruk", kills: "15", deaths: "14", assists: "4" };

const matchError = (over: Record<string, unknown>) => errorOf(matchInput, { ...FORM, ...over });
const summaryError = (summary: Record<string, unknown>) => matchError({ summary });
const rowError = (row: Record<string, unknown>) => matchError({ playerStats: [{ ...ROW, ...row }] });
const summaryOf = (summary?: Record<string, unknown>) =>
  matchInput.parse({ ...FORM, summary }).roundSummary;
const statsOf = (row: Record<string, unknown>) =>
  matchInput.parse({ ...FORM, playerStats: [{ ...ROW, ...row }] }).statRows[0].stats;

describe("maç formu: temel alanlar", () => {
  test("en az bilgiyle geçerli maç", () => {
    expect(matchInput.parse(FORM)).toMatchObject({
      teamId: "team-1",
      date: "2026-03-14T12:00:00.000Z",
      map: "Ascent",
      roundsWon: 13,
      roundsLost: 7,
      statRows: [],
    });
  });

  test("metinlerin başındaki ve sonundaki boşluk atılır", () => {
    const match = matchInput.parse({ ...FORM, map: " Ascent ", opponent: " Güney ", notes: " iyi " });
    expect(match).toMatchObject({ map: "Ascent", opponent: "Güney", notes: "iyi" });
  });

  test("boş not ve sezon bilinmiyor sayılır", () => {
    const match = matchInput.parse({ ...FORM, notes: "  ", season: "" });
    expect(match.notes).toBeUndefined();
    expect(match.season).toBeUndefined();
  });

  test.each([
    [{ map: "" }, "Harita zorunlu."],
    [{ map: "   " }, "Harita zorunlu."],
    [{ map: undefined }, "Harita zorunlu."],
    [{ opponent: "" }, "Rakip adı zorunlu."],
    [{ opponent: "a".repeat(101) }, "Rakip adı en fazla 100 karakter olabilir."],
    [{ matchType: "lig" }, "Maç türünü seçin."],
    [{ teamId: undefined }, "Takım belirtilmedi."],
    [{ date: undefined }, "Tarih zorunlu."],
    [{ roundsWon: "" }, "Skoru girin."],
    [{ roundsLost: "  " }, "Skoru girin."],
    [{ roundsWon: null }, "Skoru girin."],
    [{ roundsWon: "on üç" }, "Kazanılan round: sayı girin."],
    [{ roundsWon: "12,5" }, "Kazanılan round: tam sayı girin."],
    [{ roundsWon: "-1" }, "Kazanılan round: 0'dan küçük olamaz."],
    [{ roundsLost: "61" }, "Kaybedilen round: en fazla 60 olabilir."],
    [{ roundsWon: "Infinity" }, "Kazanılan round: sayı girin."],
    [{ roundsWon: "0", roundsLost: "0" }, "Skor 0-0 olamaz."],
  ])("%o → %s", (over, message) => {
    expect(matchError(over)).toBe(message);
  });

  test.each(["", "14.03.2026", "2026-3-14", "2026-02-30", "2025-02-29", "2026-13-01", "2026-00-10", "bugün"])(
    "geçersiz tarih reddedilir: %s",
    (date) => expect(matchError({ date })).toBe("Geçerli bir tarih girin.")
  );

  test("artık yılın 29 Şubat'ı geçerlidir", () => {
    expect(matchInput.parse({ ...FORM, date: "2024-02-29" }).date).toBe("2024-02-29T12:00:00.000Z");
  });

  test.each([
    ["maç notu", () => matchError({ notes: "a".repeat(5001) })],
    ["sezon", () => matchError({ season: "a".repeat(41) })],
    ["video sayfasındaki not", () => errorOf(matchPatch, { notes: "a".repeat(5001) })],
    ["Premier adı", () => errorOf(teamInput, { name: "Kuzey", premierName: "a".repeat(101) })],
    ["API anahtarı", () => errorOf(settingsInput, { apiKey: "a".repeat(201) })],
  ])("sınır aşımı Türkçe anlatılır: %s", (_name, error) => {
    expect(error()).not.toMatch(ENGLISH);
  });
});

describe("maç formu: round özeti", () => {
  test("özet yoksa ya da bütünüyle boşsa kaydedilmez", () => {
    expect(summaryOf(undefined)).toBeUndefined();
    expect(summaryOf({})).toBeUndefined();
    expect(summaryOf({ pistolsWon: "", pistolsPlayed: " ", siteHits: { A: "", B: "" } })).toBeUndefined();
  });

  test("boş alan 0 değil, bilinmiyor sayılır; yazılan 0 korunur", () => {
    const summary = summaryOf({ pistolsWon: "0", pistolsPlayed: "2", ecoWon: "", ecoPlayed: "" })!;
    expect(summary).toMatchObject({ pistolsWon: 0, pistolsPlayed: 2 });
    expect(summary.ecoWon).toBeUndefined();
    expect(summary.ecoPlayed).toBeUndefined();
    expect(summary.attackWon).toBeUndefined();
  });

  test("bölge sayıları", () => {
    expect(summaryOf({ siteHits: { A: "5", B: "3", C: "" } })!.siteHits).toEqual({ A: 5, B: 3 });
  });

  const PAIRS = [
    ["Pistol", "pistolsWon", "pistolsPlayed"],
    ["Saldırı", "attackWon", "attackPlayed"],
    ["Savunma", "defenseWon", "defensePlayed"],
    ["Eco", "ecoWon", "ecoPlayed"],
    ["Force", "forceWon", "forcePlayed"],
    ["Full buy", "fullWon", "fullPlayed"],
    ["Plant sonrası", "postPlantWon", "plantsFor"],
    ["Retake", "retakesWon", "plantsAgainst"],
  ] as const;

  test.each(PAIRS)("%s: çiftin yarısı yetmez, kazanılan oynananı aşamaz", (label, won, played) => {
    const half = `${label}: kazanılan ve oynananı birlikte girin.`;
    expect(summaryError({ [won]: "1" })).toBe(half);
    expect(summaryError({ [played]: "1", [won]: "" })).toBe(half);
    expect(summaryError({ [won]: "2", [played]: "1" })).toBe(
      `${label}: kazanılan, oynanandan fazla olamaz.`
    );
    expect(summaryError({ [won]: "1", [played]: "1" })).toBeNull();
  });

  test("maçta en fazla iki pistol round vardır", () => {
    expect(summaryError({ pistolsWon: "1", pistolsPlayed: "3" })).toBe(
      "Pistol oynanan: en fazla 2 olabilir."
    );
  });

  // Skor 13-7: 20 round oynandı, 13'ü kazanıldı.
  test("saldırı ve savunma skora uymalı", () => {
    const halves = (attackWon: number, attackPlayed: number, defenseWon: number, defensePlayed: number) =>
      summaryError({ attackWon, attackPlayed, defenseWon, defensePlayed });
    expect(halves(8, 12, 5, 8)).toBeNull();
    expect(halves(8, 12, 5, 9)).toMatch(/toplamı 20 olmalı/);
    expect(halves(8, 12, 4, 8)).toMatch(/toplamı 13 olmalı/);
    expect(summaryError({ attackWon: "8", attackPlayed: "12" })).toBeNull();
    expect(summaryError({ attackWon: "8", attackPlayed: "21" })).toMatch(/13-7 skoruyla uyuşmuyor/);
  });

  test("tek yarıda kazanılan, maçta kazanılandan fazla olamaz", () => {
    expect(summaryError({ attackWon: "14", attackPlayed: "15" })).not.toBeNull();
  });
});

describe("maç formu: oyuncu satırı", () => {
  test("sayılar okunur, boşlar bilinmiyor kalır", () => {
    const stats = statsOf({ agent: "Jett", acs: "231,5", hsPct: "12.5", kastPct: "", adr: null })!;
    expect(stats).toMatchObject({ playerId: "pl-1", agent: "Jett", kills: 15, deaths: 14, assists: 4 });
    expect(stats.acs).toBe(231.5);
    expect(stats.hsPct).toBe(12.5);
    for (const key of ["kastPct", "adr", "firstKills", "tradedDeaths", "clutchAttempts"] as const)
      expect(stats[key]).toBeUndefined();
    expect(stats).not.toHaveProperty("name");
  });

  test("hiç sayı girilmediyse oyuncu oynamamıştır", () => {
    expect(statsOf({ agent: "Jett", kills: "", deaths: " ", assists: undefined })).toBeNull();
  });

  test("0-0-0 yazılan oyuncu oynamıştır", () => {
    expect(statsOf({ kills: "0", deaths: "0", assists: "0" })).toMatchObject({ kills: 0, deaths: 0 });
  });

  test.each([
    [{ assists: "" }, "Doruk: kill, ölüm ve asist birlikte girilmeli."],
    [{ kills: "", deaths: "", assists: "", acs: "200" }, "Doruk: kill, ölüm ve asist birlikte girilmeli."],
    [{ name: "", assists: "" }, "Oyuncu: kill, ölüm ve asist birlikte girilmeli."],
    [{ firstKills: "16" }, "Doruk: ilk kill, toplam kill'den fazla olamaz."],
    [{ firstDeaths: "15" }, "Doruk: ilk ölüm, toplam ölümden fazla olamaz."],
    [{ tradedDeaths: "15" }, "Doruk: takas edilen ölüm, toplam ölümden fazla olamaz."],
    [{ clutchAttempts: "2" }, "Doruk: 1vX ve kazanılan 1vX birlikte girilmeli."],
    [{ clutchWins: "2" }, "Doruk: 1vX ve kazanılan 1vX birlikte girilmeli."],
    [{ clutchAttempts: "1", clutchWins: "2" }, "Doruk: kazanılan 1vX, girilen 1vX'ten fazla olamaz."],
    [{ kills: "çok" }, "Kill: sayı girin."],
    [{ kills: "1,5" }, "Kill: tam sayı girin."],
    [{ hsPct: "101" }, "HS%: en fazla 100 olabilir."],
    [{ kastPct: "-1" }, "KAST%: 0'dan küçük olamaz."],
  ])("%o → %s", (row, message) => {
    expect(rowError(row)).toBe(message);
  });

  test("sınırdaki değerler geçerlidir", () => {
    const row = { firstKills: "15", firstDeaths: "14", tradedDeaths: "14", clutchAttempts: "2", clutchWins: "2" };
    expect(rowError(row)).toBeNull();
  });
});

describe("video bağlantısı ve maç notu", () => {
  test.each([
    ["video.test/izle?v=1", "https://video.test/izle?v=1"],
    ["  www.video.test/a  ", "https://www.video.test/a"],
    ["http://video.test/a", "http://video.test/a"],
    ["HTTPS://video.test/a", "HTTPS://video.test/a"],
  ])("%s → %s", (vodUrl, expected) => {
    expect(matchPatch.parse({ vodUrl }).vodUrl).toBe(expected);
  });

  test.each(["javascript:alert(1)", "data:text/html,x", "ftp://video.test/a", "iki kelime"])(
    "bağlantı olamayan metin reddedilir: %s",
    (vodUrl) => expect(errorOf(matchPatch, { vodUrl })).toMatch(/internet adresi/)
  );

  test("boş alan silme isteğidir, gönderilmeyen alan değişmez", () => {
    expect(matchPatch.parse({ vodUrl: "", notes: " " })).toEqual({ vodUrl: null, notes: null });
    expect(matchPatch.parse({ notes: "iyi" }).vodUrl).toBeUndefined();
    expect(matchPatch.parse({ vodUrl: "video.test" }).notes).toBeUndefined();
  });
});

describe("video zaman notu", () => {
  const NOTE = { tag: "retake", note: "geç kaldık" };
  const timeOf = (time?: string) => noteInput.parse({ ...NOTE, time }).time;

  test.each([
    ["12:34", 754],
    ["1:02:03", 3723],
    ["0:00", 0],
    ["45", 45],
    [" 2:05 ", 125],
    ["", undefined],
    [undefined, undefined],
  ])("%s → %s saniye", (time, seconds) => {
    expect(timeOf(time)).toBe(seconds);
  });

  test.each(["12:99", "1:60:00", "12:", "-1:00", "1:2:3:4", "beşinci dakika"])(
    "geçersiz zaman reddedilir: %s",
    (time) => expect(errorOf(noteInput, { ...NOTE, time })).toMatch(/dakika:saniye/)
  );

  test("round numarası isteğe bağlıdır", () => {
    expect(noteInput.parse({ ...NOTE, roundNo: "" }).roundNo).toBeUndefined();
    expect(noteInput.parse({ ...NOTE, roundNo: "7" }).roundNo).toBe(7);
    expect(errorOf(noteInput, { ...NOTE, roundNo: "yedi" })).toBe("Round numarası sayı olmalı.");
    expect(errorOf(noteInput, { ...NOTE, roundNo: "0" })).toBe("Round numarası 1'den başlar.");
    expect(errorOf(noteInput, { ...NOTE, roundNo: "61" })).toMatch(/^Round numarası/);
  });

  test("boş not reddedilir", () => {
    expect(errorOf(noteInput, { ...NOTE, note: "  " })).toBe("Not zorunlu.");
  });
});

describe("takım, rakip ve hesap adı", () => {
  test("boş alanlar bilinmiyor sayılır, etiketin # işareti atılır", () => {
    const team = teamInput.parse({ name: " Kuzey ", tag: "#KZY", division: "", premierName: " ", premierTag: "" });
    expect(team).toMatchObject({ name: "Kuzey", tag: "KZY", removedPlayerIds: [] });
    expect(team.division).toBeUndefined();
    expect(team.premierName).toBeUndefined();
    expect(team.premierTag).toBeUndefined();
    expect(team.players).toBeUndefined();
  });

  test("yalnızca # yazılan etiket boş sayılır", () => {
    expect(teamInput.parse({ name: "Kuzey", tag: "#" }).tag).toBeUndefined();
  });

  test.each([
    [{ name: "" }, "Takım adı zorunlu."],
    [{ name: "a".repeat(101) }, "Takım adı en fazla 100 karakter olabilir."],
    [{ name: "Kuzey", tag: "a".repeat(21) }, "Etiket çok uzun."],
    [{ name: "Kuzey", division: "elit" }, "Küme geçersiz."],
    [{ name: "Kuzey", division: "23" }, "Küme geçersiz."],
    [{ name: "Kuzey", players: [{ name: " ", role: "flex" }] }, "Oyuncu adı zorunlu."],
    [{ name: "Kuzey", players: [{ name: "Doruk", role: "igl" }] }, "Rol seçin."],
  ])("takım: %o → %s", (value, message) => {
    expect(errorOf(teamInput, value)).toBe(message);
  });

  test("rakip adı zorunludur, etiketi değildir", () => {
    expect(opponentInput.parse({ name: "Güney" }).tag).toBeUndefined();
    expect(errorOf(opponentInput, { name: "" })).toBe("Rakip adı zorunlu.");
  });

  test.each([
    ["Doruk#TR1", { name: "Doruk", tag: "TR1" }],
    [" Uzun Ad # TR1 ", { name: "Uzun Ad", tag: "TR1" }],
    ["a#b#c", { name: "a#b", tag: "c" }],
  ])("Riot ID %s okunur", (riotId, expected) => {
    expect(riotIdInput.parse({ riotId }).riotId).toEqual(expected);
  });

  test.each(["Doruk", "#TR1", "Doruk#", " # ", ""])("Riot ID '%s' reddedilir", (riotId) => {
    expect(errorOf(riotIdInput, { riotId })).toMatch(/ad#etiket/);
  });
});

describe("ayarlar formu", () => {
  test("bölge ve harita havuzu denetlenir", () => {
    expect(settingsInput.parse({ apiKey: " anahtar ", region: "eu", mapPool: ["Bind"] })).toEqual({
      apiKey: "anahtar",
      region: "eu",
      mapPool: ["Bind"],
    });
    expect(errorOf(settingsInput, { region: "mars" })).toBe("Bölge seçin.");
    expect(errorOf(settingsInput, { mapPool: [] })).toBe("En az bir harita seçin.");
  });
});
