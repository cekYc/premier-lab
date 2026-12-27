// Diskten ve yedek dosyasından gelen verinin doğrulanması + eski sürüm geçişi.
import { z } from "zod";
import { tr } from "zod/locales";
import { DIVISIONS } from "../domain/game";
import { MATCH_TYPES, ROLES, resultOf, type Database } from "../domain/types";
import { localDay, toIso } from "../domain/time";
import { cleanV1 } from "./legacy";

// Özel mesajı olmayan kurallar da Türkçe anlatılsın
z.config(tr());

export const DB_VERSION = 2;

const id = z.string().min(1).max(200);
const text = (max: number) => z.string().max(max);
const count = z.number().int().min(0).max(10_000);
const optCount = count.optional();
const percent = z.number().min(0).max(100).optional();

export const playerSchema = z.object({
  id,
  puuid: text(200).optional(),
  name: text(100).min(1),
  tag: text(20).optional(),
  role: z.enum(ROLES).catch("flex"),
  nameEdited: z.boolean().optional(),
  roleGuessed: z.boolean().optional(),
  agentPool: z.array(text(40)).max(60).catch([]),
});

export const teamSchema = z.object({
  id,
  name: text(100).min(1),
  tag: text(20).optional(),
  region: text(20).optional(),
  division: z.number().int().min(1).max(DIVISIONS.length).optional().catch(undefined),
  kind: z.enum(["own", "opponent"]).catch("own"),
  premierName: text(100).optional(),
  premierTag: text(20).optional(),
  scanCache: z.array(text(200)).max(1000).optional(),
  ignoredMatches: z.array(text(200)).max(5000).optional(),
  failedMatches: z.record(text(200), count).optional(),
  players: z.array(playerSchema).max(500),
});

const buy = z.enum(["pistol", "eco", "force", "full"]).optional().catch(undefined);

const roundSchema = z.object({
  number: z.number().int().min(1).max(200),
  side: z.enum(["attack", "defense"]).optional(),
  won: z.boolean(),
  ourBuy: buy,
  theirBuy: buy,
  site: text(5).optional(),
  plantedBy: z.enum(["us", "them"]).optional(),
  winMethod: z
    .enum(["elimination", "detonation", "defuse", "time", "surrender"])
    .optional()
    .catch(undefined),
  firstKillByUs: z.boolean().optional(),
  firstKillPlayerId: text(200).optional(),
  firstDeathPlayerId: text(200).optional(),
});

const summarySchema = z.object({
  pistolsWon: optCount,
  pistolsPlayed: optCount,
  attackWon: optCount,
  attackPlayed: optCount,
  defenseWon: optCount,
  defensePlayed: optCount,
  ecoWon: optCount,
  ecoPlayed: optCount,
  forceWon: optCount,
  forcePlayed: optCount,
  fullWon: optCount,
  fullPlayed: optCount,
  plantsFor: optCount,
  postPlantWon: optCount,
  plantsAgainst: optCount,
  retakesWon: optCount,
  siteHits: z.record(text(5), count).optional(),
});

const statsSchema = z.object({
  playerId: id,
  agent: text(40).optional(),
  kills: count,
  deaths: count,
  assists: count,
  acs: z.number().min(0).max(10_000).optional(),
  adr: z.number().min(0).max(10_000).optional(),
  hsPct: percent,
  kastPct: percent,
  firstKills: optCount,
  firstDeaths: optCount,
  tradedDeaths: optCount,
  tradeKills: optCount,
  clutchAttempts: optCount,
  clutchWins: optCount,
  clutchExpected: z.number().min(0).max(100).optional(),
  multikills: z.object({ k3: count, k4: count, k5: count }).optional(),
  creditsSpent: z.number().min(0).max(10_000_000).optional(),
});

/** Bir maça eklenebilecek not sayısı ve notun VOD içindeki en geç anı (100 saat). */
export const MAX_VOD_NOTES = 1000;
export const MAX_VOD_SECONDS = 360_000;

const vodNoteSchema = z.object({
  id,
  timeSec: z.number().min(0).max(MAX_VOD_SECONDS).optional(),
  roundNo: z.number().int().min(1).max(200).optional(),
  tag: text(40),
  note: text(2000),
});

/** Yalnızca http(s): "javascript:" gibi adresler bağlantı olarak saklanamaz. */
export const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => {
    try {
      const url = new URL(v);
      return ["http:", "https:"].includes(url.protocol) && url.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Geçerli bir internet adresi yazın, ör. https://youtu.be/...");

const isoDate = z.string().transform((v, ctx) => {
  const iso = toIso(v);
  if (!iso) {
    ctx.addIssue({ code: "custom", message: "Geçersiz tarih." });
    return z.NEVER;
  }
  return iso;
});

export const matchSchema = z
  .object({
    id,
    teamId: id,
    source: z.enum(["manual", "henrikdev", "demo"]).catch("manual"),
    sourceMatchId: text(200).optional(),
    importVersion: z.number().int().min(1).optional(),
    date: isoDate,
    seq: z.number().int().min(0).optional(),
    season: text(40).optional(),
    map: text(60).min(1),
    opponent: text(100),
    opponentTag: text(20).optional(),
    matchType: z.enum(MATCH_TYPES).catch("other"),
    roundsWon: count,
    roundsLost: count,
    result: z.enum(["win", "loss", "draw"]).optional().catch(undefined),
    startedSide: z.enum(["attack", "defense"]).optional(),
    rounds: z.array(roundSchema).max(200).optional(),
    roundSummary: summarySchema.optional(),
    playerStats: z.array(statsSchema).max(50),
    notes: text(5000).optional(),
    vodUrl: httpUrl.optional().catch(undefined),
    vodNotes: z.array(vodNoteSchema).max(MAX_VOD_NOTES).optional(),
  })
  .transform((m) => ({ ...m, result: m.result ?? resultOf(m.roundsWon, m.roundsLost) }));

const dbSchema = z.object({
  version: z.number().int().min(1).max(DB_VERSION).default(1),
  teams: z.array(teamSchema).max(1000),
  matches: z.array(matchSchema).max(50_000),
});

export type ParseResult = { ok: true; db: Database } | { ok: false; error: string };

export function parseDatabase(raw: unknown): ParseResult {
  const parsed = dbSchema.safeParse(cleanV1(raw));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `${issue.path.join(".") || "dosya"}: ${issue.message}` };
  }
  return { ok: true, db: migrate(parsed.data) };
}

function migrate(data: z.infer<typeof dbSchema>): Database {
  const matches = data.version >= 2 ? data.matches : data.matches.map(fromV1(data.matches));
  return { version: DB_VERSION, teams: data.teams, matches };
}

/**
 * Sürüm 1'in indirdiği maçlardaki iki hatayı temizler:
 * - Yalnızca hayatta kalınan 1vX'ler sayılıyordu (kazanma oranı hep yüksek çıkıyordu)
 *   ve bir intikam kill'i birden fazla yazılabiliyordu. Ham veri saklanmadığı için
 *   düzeltilemez; alanlar "veri yok" yapılır, sonraki senkron maçı yeniden hesaplar.
 * - Aynı günün maçları indirilme sırasına (yeniden eskiye) göre numaralanıyordu.
 *   O gün elle girilmiş maç yoksa sıra gerçek saatten bulunur.
 */
function fromV1(all: z.infer<typeof matchSchema>[]) {
  const dayKey = (m: { teamId: string; date: string }) => `${m.teamId}|${localDay(m.date)}`;
  const manualDays = new Set(all.filter((m) => m.source !== "henrikdev").map(dayKey));
  return (m: z.infer<typeof matchSchema>) =>
    m.source !== "henrikdev"
      ? m
      : {
          ...m,
          seq: manualDays.has(dayKey(m)) ? m.seq : undefined,
          playerStats: m.playerStats.map((ps) => ({
            ...ps,
            clutchAttempts: undefined,
            clutchWins: undefined,
            tradeKills: undefined,
          })),
        };
}

/** Yedek dosyasında birbiriyle çelişen kayıt var mı? */
export function integrityProblem(db: Database): string | null {
  const repeated = (ids: string[]) => ids.find((id, i) => ids.indexOf(id) !== i);
  const team = repeated(db.teams.map((t) => t.id));
  if (team) return `aynı takım iki kez yazılmış: ${team}`;
  const match = repeated(db.matches.map((m) => m.id));
  if (match) return `aynı maç iki kez yazılmış: ${match}`;
  const teams = new Set(db.teams.map((t) => t.id));
  const orphan = db.matches.find((m) => !teams.has(m.teamId));
  return orphan ? `${orphan.id} maçının takımı dosyada yok` : null;
}
