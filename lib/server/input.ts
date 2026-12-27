// Formlardan gelen verinin doğrulanması. Boş alan "bilinmiyor" demektir ve
// `undefined` olur; hiçbir zaman 0'a çevrilmez.
import { z } from "zod";
import { DIVISIONS, REGIONS } from "../domain/game";
import { dayToIso, parseClock } from "../domain/time";
import { MATCH_TYPES, ROLES, type PlayerMatchStats, type RoundSummary } from "../domain/types";
import { httpUrl, MAX_VOD_SECONDS } from "./schema";

const isBlank = (v: unknown) =>
  v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/** Boş → undefined; "12" → 12; "abc" → hata. */
const field = (label: string, max: number, integer = true) =>
  z.preprocess(
    (v) =>
      isBlank(v)
        ? undefined
        : typeof v === "string"
          ? Number(v.trim().replace(/^%\s*|\s*%$/g, "").replace(",", "."))
          : v,
    z
      .number({ error: `${label}: sayı girin.` })
      .min(0, `${label}: 0'dan küçük olamaz.`)
      .max(max, `${label}: en fazla ${max} olabilir.`)
      .refine((n) => !integer || Number.isInteger(n), `${label}: tam sayı girin.`)
      .optional()
  );

const required = (label: string, max: number) =>
  z
    .string({ error: `${label} zorunlu.` })
    .trim()
    .min(1, `${label} zorunlu.`)
    .max(max, `${label} en fazla ${max} karakter olabilir.`);

const tooLong = (max: number) => `En fazla ${max} karakter yazabilirsiniz.`;

const optionalText = (max: number) =>
  z.preprocess((v) => (isBlank(v) ? undefined : v), z.string().trim().max(max, tooLong(max)).optional());

const tag = z.preprocess((v) => {
  const text = isBlank(v) ? "" : String(v).trim().replace(/^#/, "").trim();
  return text || undefined;
}, z.string().max(20, "Etiket çok uzun.").optional());

// ─── Maç ───────────────────────────────────────────────────────────────────

const SUMMARY_PAIRS = [
  ["Pistol", "pistolsWon", "pistolsPlayed", 2],
  ["Saldırı", "attackWon", "attackPlayed", 60],
  ["Savunma", "defenseWon", "defensePlayed", 60],
  ["Eco", "ecoWon", "ecoPlayed", 60],
  ["Force", "forceWon", "forcePlayed", 60],
  ["Full buy", "fullWon", "fullPlayed", 60],
  ["Plant sonrası", "postPlantWon", "plantsFor", 60],
  ["Retake", "retakesWon", "plantsAgainst", 60],
] as const;

const summarySchema = z
  .object({
    ...(Object.fromEntries(
      SUMMARY_PAIRS.flatMap(([label, won, played, max]) => [
        [won, field(`${label} kazanılan`, max)],
        [played, field(`${label} oynanan`, max)],
      ])
    ) as Record<
      (typeof SUMMARY_PAIRS)[number][1] | (typeof SUMMARY_PAIRS)[number][2],
      ReturnType<typeof field>
    >),
    siteHits: z
      .object({ A: field("A", 60), B: field("B", 60), C: field("C", 60) })
      .partial()
      .optional(),
  })
  .transform((s, ctx): RoundSummary | undefined => {
    for (const [label, won, played] of SUMMARY_PAIRS) {
      const w = s[won];
      const p = s[played];
      if ((w === undefined) !== (p === undefined))
        ctx.addIssue({ code: "custom", message: `${label}: kazanılan ve oynananı birlikte girin.` });
      else if (w !== undefined && p !== undefined && w > p)
        ctx.addIssue({ code: "custom", message: `${label}: kazanılan, oynanandan fazla olamaz.` });
    }
    const hits = Object.entries(s.siteHits ?? {}).filter(([, n]) => n);
    const siteHits = hits.length > 0 ? (Object.fromEntries(hits) as Record<string, number>) : undefined;
    const summary = { ...s, siteHits };
    return Object.values(summary).some((v) => v !== undefined) ? summary : undefined;
  });

const STAT_FIELDS = {
  kills: field("Kill", 200),
  deaths: field("Ölüm", 200),
  assists: field("Asist", 200),
  acs: field("ACS", 1000, false),
  adr: field("ADR", 1000, false),
  hsPct: field("HS%", 100, false),
  kastPct: field("KAST%", 100, false),
  firstKills: field("İlk kill", 60),
  firstDeaths: field("İlk ölüm", 60),
  tradedDeaths: field("Takas edilen ölüm", 200),
  clutchAttempts: field("1vX", 60),
  clutchWins: field("Kazanılan 1vX", 60),
};

/** Formda gösterilen oyuncu; hiç sayı girilmediyse `stats` null'dır (oynamadı). */
export interface StatRow {
  playerId: string;
  stats: PlayerMatchStats | null;
}

const statRow = z
  .object({
    playerId: z.string().min(1).max(200),
    name: optionalText(100),
    agent: optionalText(40),
    ...STAT_FIELDS,
  })
  .transform((row, ctx): StatRow => {
    const { name, kills, deaths, assists, ...rest } = row;
    const numbers = Object.keys(STAT_FIELDS).map((k) => row[k as keyof typeof STAT_FIELDS]);
    if (numbers.every((n) => n === undefined)) return { playerId: rest.playerId, stats: null };
    const who = name ?? "Oyuncu";
    const fail = (message: string) => {
      ctx.addIssue({ code: "custom", message: `${who}: ${message}` });
      return z.NEVER;
    };
    if (kills === undefined || deaths === undefined || assists === undefined)
      return fail("kill, ölüm ve asist birlikte girilmeli.");
    if ((rest.firstKills ?? 0) > kills) return fail("ilk kill, toplam kill'den fazla olamaz.");
    if ((rest.firstDeaths ?? 0) > deaths) return fail("ilk ölüm, toplam ölümden fazla olamaz.");
    if ((rest.tradedDeaths ?? 0) > deaths) return fail("takas edilen ölüm, toplam ölümden fazla olamaz.");
    if ((rest.clutchAttempts === undefined) !== (rest.clutchWins === undefined))
      return fail("1vX ve kazanılan 1vX birlikte girilmeli.");
    if ((rest.clutchWins ?? 0) > (rest.clutchAttempts ?? 0))
      return fail("kazanılan 1vX, girilen 1vX'ten fazla olamaz.");
    return { playerId: rest.playerId, stats: { ...rest, kills, deaths, assists } };
  });

export const matchInput = z
  .object({
    teamId: z.string({ error: "Takım belirtilmedi." }).min(1).max(200),
    date: z.string({ error: "Tarih zorunlu." }).transform((v, ctx) => {
      const iso = dayToIso(v.trim());
      if (iso) return iso;
      ctx.addIssue({ code: "custom", message: "Geçerli bir tarih girin." });
      return z.NEVER;
    }),
    map: required("Harita", 60),
    opponent: required("Rakip adı", 100),
    matchType: z.enum(MATCH_TYPES, { error: "Maç türünü seçin." }),
    season: optionalText(40),
    roundsWon: field("Kazanılan round", 60),
    roundsLost: field("Kaybedilen round", 60),
    summary: summarySchema.optional(),
    playerStats: z.array(statRow).max(50).default([]),
    notes: optionalText(5000),
  })
  .transform((m, ctx) => {
    const { summary, playerStats, roundsWon, roundsLost, ...rest } = m;
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (roundsWon === undefined || roundsLost === undefined) {
      fail("Skoru girin.");
      return z.NEVER;
    }
    const total = roundsWon + roundsLost;
    if (total === 0) fail("Skor 0-0 olamaz.");
    const sides = [
      { label: "Saldırı", won: summary?.attackWon, played: summary?.attackPlayed },
      { label: "Savunma", won: summary?.defenseWon, played: summary?.defensePlayed },
    ].filter((s): s is { label: string; won: number; played: number } => s.won !== undefined);
    for (const s of sides)
      if (s.won > roundsWon || s.played - s.won > roundsLost)
        fail(`${s.label} roundları ${roundsWon}-${roundsLost} skoruyla uyuşmuyor.`);
    if (sides.length === 2) {
      if (sides[0].played + sides[1].played !== total)
        fail(`Saldırı ve savunma roundlarının toplamı ${total} olmalı.`);
      if (sides[0].won + sides[1].won !== roundsWon)
        fail(`Saldırı ve savunmada kazanılanların toplamı ${roundsWon} olmalı.`);
    }
    return {
      ...rest,
      roundsWon,
      roundsLost,
      roundSummary: summary,
      statRows: playerStats,
    };
  });

export type MatchInput = z.output<typeof matchInput>;

export const matchPatch = z.object({
  vodUrl: z
    .preprocess((v) => {
      if (isBlank(v)) return null;
      const text = String(v).trim();
      return /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
    }, httpUrl.nullable())
    .optional(),
  notes: z.preprocess((v) => (isBlank(v) ? null : v), z.string().trim().max(5000, tooLong(5000)).nullable()).optional(),
});

export const noteInput = z.object({
  time: z
    .preprocess((v) => (isBlank(v) ? undefined : v), z.string().optional())
    .transform((v, ctx) => {
      if (v === undefined) return undefined;
      const sec = parseClock(v);
      if (sec !== null && sec <= MAX_VOD_SECONDS) return sec;
      ctx.addIssue({ code: "custom", message: "Zamanı dakika:saniye biçiminde yazın, ör. 12:34." });
      return z.NEVER;
    }),
  roundNo: z.preprocess(
    (v) => (isBlank(v) ? undefined : Number(v)),
    z.number({ error: "Round numarası sayı olmalı." }).int().min(1, "Round numarası 1'den başlar.").max(60).optional()
  ),
  tag: z.string().trim().min(1).max(40),
  note: required("Not", 2000),
});

// ─── Takım ─────────────────────────────────────────────────────────────────

export const teamInput = z.object({
  name: required("Takım adı", 100),
  tag,
  division: z.preprocess(
    (v) => (isBlank(v) ? undefined : Number(v)),
    z.number({ error: "Küme geçersiz." }).int().min(1).max(DIVISIONS.length).optional()
  ),
  premierName: optionalText(100),
  premierTag: tag,
  players: z
    .array(
      z.object({
        id: optionalText(200),
        name: required("Oyuncu adı", 100),
        tag,
        role: z.enum(ROLES, { error: "Rol seçin." }),
        agentPool: z.array(z.string().trim().min(1).max(40)).max(60).default([]),
      })
    )
    .max(100)
    .optional(),
  /** Formda silinen oyuncular. Listede olmayan oyuncu silinmiş sayılmaz. */
  removedPlayerIds: z.array(z.string()).max(100).default([]),
});

export type TeamInput = z.output<typeof teamInput>;

export const opponentInput = z.object({ name: required("Rakip adı", 100), tag });

export const riotIdInput = z.object({
  riotId: z.string().transform((v, ctx) => {
    const i = v.lastIndexOf("#");
    const name = v.slice(0, i).trim();
    const riotTag = v.slice(i + 1).trim();
    if (i > 0 && name && riotTag) return { name, tag: riotTag };
    ctx.addIssue({ code: "custom", message: "Riot ID'yi ad#etiket biçiminde yazın, ör. Oyuncu#TR1." });
    return z.NEVER;
  }),
});

export const settingsInput = z.object({
  /** Boş gönderilen anahtar mevcut olanı değiştirmez; null siler. */
  apiKey: z.string().trim().max(200, "API anahtarı çok uzun.").nullable().optional(),
  region: z.enum(REGIONS, { error: "Bölge seçin." }).optional(),
  mapPool: z.array(z.string().min(1).max(60)).min(1, "En az bir harita seçin.").max(30).optional(),
});
