// HenrikDev v4 maç yanıtını kanonik modele çevirir.
//
// Resmi olmayan bir API olduğu için hiçbir alana güvenilmez: eksik alan
// `undefined` olur, maç anlaşılamıyorsa hata METNİ döner, istisna fırlatılmaz.
import { z } from "zod";
import { toIso } from "../domain/time";
import {
  resultOf,
  type BuyType,
  type Match,
  type PlayerMatchStats,
  type RoundRecord,
  type Side,
  type WinMethod,
} from "../domain/types";
import { matchSchema } from "../server/schema";
import { deriveStats, openingKill, type Kill, type TimelineRound } from "../analysis/timeline";

/** Hesaplama değişince artırılır; senkron eski sürümle gelen maçları yeniler. */
export const IMPORT_VERSION = 2;

// ─── Ham yanıt ─────────────────────────────────────────────────────────────

const optional = <T extends z.ZodType>(schema: T) => schema.nullish().catch(undefined);
const text = optional(z.string());
const number = optional(z.number());

const actor = optional(z.object({ puuid: text, team: text, team_id: text }));
const premierRoster = optional(z.object({ id: text, name: text, tag: text }));

const rawPlayer = z.object({
  puuid: text,
  name: text,
  tag: text,
  team_id: text,
  agent: optional(z.object({ name: text })),
  stats: optional(
    z.object({
      score: number,
      kills: number,
      deaths: number,
      assists: number,
      headshots: number,
      bodyshots: number,
      legshots: number,
      damage: optional(z.object({ dealt: number })),
    })
  ),
  economy: optional(z.object({ spent: optional(z.object({ overall: number })) })),
});

const rawRound = z.object({
  result: text,
  winning_team: text,
  winning_team_role: text,
  plant: optional(z.object({ round_time_in_ms: number, site: text, player: actor })),
  defuse: optional(z.object({ round_time_in_ms: number })),
  stats: z
    .array(
      z.object({
        player: actor,
        economy: optional(z.object({ loadout_value: number })),
        damage_events: z.array(z.object({ player: actor, damage: number })).nullish().catch(undefined),
      })
    )
    .catch([]),
});

const rawKill = z.object({
  round: number,
  time_in_round_in_ms: number,
  killer: actor,
  victim: actor,
  weapon: optional(z.object({ type: text })),
  assistants: z.array(z.object({ puuid: text })).catch([]),
});

const rawMatch = z.object({
  metadata: z.object({
    match_id: z.string().min(1),
    map: optional(z.object({ name: text })),
    started_at: z.unknown(),
    is_completed: optional(z.boolean()),
    season: optional(z.object({ short: text })),
    queue: optional(z.object({ id: text, name: text })),
  }),
  players: z.array(rawPlayer).min(1),
  teams: z
    .array(
      z.object({
        team_id: z.string().min(1),
        rounds: optional(z.object({ won: number, lost: number })),
        won: optional(z.boolean()),
        premier_roster: premierRoster,
      })
    )
    .length(2),
  rounds: z.array(rawRound).catch([]),
  kills: z.array(rawKill).catch([]),
});

type RawMatch = z.infer<typeof rawMatch>;
type RawRound = z.infer<typeof rawRound>;

// ─── Okunabilir hâl ────────────────────────────────────────────────────────

export interface ParsedPlayer {
  puuid: string;
  /** Premier maçlarında API adı boş gönderebilir. */
  name?: string;
  tag?: string;
  agent?: string;
}

export interface PremierIdentity {
  name: string;
  tag?: string;
  /** Biliniyorsa HenrikDev takım kimlikleri; isimden daha kesindir. */
  ids?: readonly string[];
}

/** Takım tarafı seçilmeden önceki maç; iki takım da görülebilir. */
export interface RemoteMatch {
  id: string;
  raw: RawMatch;
}

export function readRemoteMatch(data: unknown): RemoteMatch | null {
  const parsed = rawMatch.safeParse(data);
  if (!parsed.success) return null;
  const raw = parsed.data;
  // Teslim olunan maçta oynanmayan roundlar sona boş kayıt olarak eklenir.
  return {
    id: raw.metadata.match_id,
    raw: { ...raw, rounds: raw.rounds.filter((r) => !norm(r.result).startsWith("surrender")) },
  };
}

const norm = (s?: string | null) => (s ?? "").trim().toLocaleLowerCase("en");

const sameTeam = (roster: RawMatch["teams"][number]["premier_roster"], id: PremierIdentity) =>
  (roster?.id && id.ids?.includes(roster.id)) ||
  (Boolean(roster?.name) &&
    norm(roster?.name) === norm(id.name) &&
    (!id.tag || norm(roster?.tag) === norm(id.tag)));

/** Premier adı eşleşen tarafın kimliği ("Red" / "Blue"). */
export const findSide = (m: RemoteMatch, identity: PremierIdentity): string | null => {
  const hits = m.raw.teams.filter((t) => sameTeam(t.premier_roster, identity));
  return hits.length === 1 ? hits[0].team_id : null;
};

/** Oyuncunun bu maçta oynadığı Premier takımı. */
export function premierTeamOf(m: RemoteMatch, riotName: string, riotTag: string): PremierIdentity | null {
  const player = m.raw.players.find(
    (p) => norm(p.name) === norm(riotName) && norm(p.tag) === norm(riotTag)
  );
  const roster = m.raw.teams.find((t) => t.team_id === player?.team_id)?.premier_roster;
  return roster?.name ? { name: roster.name, tag: roster.tag ?? undefined } : null;
}

export const playersOf = (m: RemoteMatch, side: string): ParsedPlayer[] =>
  m.raw.players
    .filter((p) => p.team_id === side && p.puuid)
    .map((p) => ({
      puuid: p.puuid!,
      name: p.name?.trim() || undefined,
      tag: p.tag?.trim() || undefined,
      agent: p.agent?.name ?? undefined,
    }));

// ─── Çeviri ────────────────────────────────────────────────────────────────

export type ParseOutcome = { ok: true; match: Match } | { ok: false; error: string };

/**
 * Maçı `side` tarafının gözünden çevirir.
 * `playerIds`: puuid → bizim oyuncu kimliğimiz.
 */
export function toMatch(
  remote: RemoteMatch,
  side: string,
  teamId: string,
  playerIds: ReadonlyMap<string, string>
): ParseOutcome {
  const { raw } = remote;
  const ours = raw.teams.find((t) => t.team_id === side);
  const theirs = raw.teams.find((t) => t.team_id !== side);
  if (!ours || !theirs) return { ok: false, error: "Takımlar ayırt edilemedi." };
  if (raw.metadata.is_completed === false) return { ok: false, error: "Maç henüz bitmemiş." };

  const date = toIso(raw.metadata.started_at);
  if (!date) return { ok: false, error: "Maçın tarihi okunamadı." };

  const roundsWon = ours.rounds?.won ?? raw.rounds.filter((r) => r.winning_team === side).length;
  const roundsLost =
    ours.rounds?.lost ?? raw.rounds.filter((r) => r.winning_team === theirs.team_id).length;
  if (roundsWon + roundsLost === 0) return { ok: false, error: "Maçın skoru okunamadı." };

  const teamOf = new Map(
    raw.players.flatMap((p) => (p.puuid && p.team_id ? [[p.puuid, p.team_id] as const] : []))
  );
  const kills = groupKills(raw);
  const attackers = attackersByRound(raw.rounds, [side, theirs.team_id]);
  const rosterId = (puuid?: string | null) => (puuid ? playerIds.get(puuid) : undefined);

  const rounds: RoundRecord[] = raw.rounds.map((r, i) => {
    const opening = openingKill(kills[i], teamOf);
    const openedByUs = opening ? teamOf.get(opening.killer) === side : undefined;
    const planter = plantTeam(r);
    const live = planter !== null && plantWasLive(r, kills[i], raw);
    return {
      number: i + 1,
      side: attackers[i] ? sideOf(attackers[i], side) : undefined,
      won: r.winning_team === side,
      ourBuy: classifyBuy(r, i, side, teamOf),
      theirBuy: classifyBuy(r, i, theirs.team_id, teamOf),
      site: planter ? (r.plant?.site ?? undefined) : undefined,
      plantedBy: live ? (planter === side ? "us" : "them") : undefined,
      winMethod: winMethod(r.result),
      firstKillByUs: openedByUs,
      firstKillPlayerId: openedByUs ? rosterId(opening?.killer) : undefined,
      firstDeathPlayerId: openedByUs === false ? rosterId(opening?.victim) : undefined,
    };
  });

  const match = matchSchema.safeParse({
      id: `hd-${teamId}-${remote.id}`,
      teamId,
      source: "henrikdev",
      sourceMatchId: remote.id,
      importVersion: IMPORT_VERSION,
      date,
      season: raw.metadata.season?.short?.toLowerCase() ?? undefined,
      map: raw.metadata.map?.name?.trim() || "Bilinmeyen harita",
      opponent: theirs.premier_roster?.name?.trim() || "Bilinmeyen rakip",
      opponentTag: theirs.premier_roster?.tag?.trim() || undefined,
      matchType: isPremier(raw) ? "premier" : "other",
      roundsWon,
      roundsLost,
      // Teslim olunan maçı, skoru geride olan takım kazanmış olabilir
      result: ours.won ? "win" : theirs.won ? "loss" : resultOf(roundsWon, roundsLost),
      startedSide: rounds[0]?.side,
      rounds: rounds.length > 0 ? rounds : undefined,
      playerStats: playerStats(raw, side, kills, roundsWon + roundsLost, playerIds),
  });
  return match.success
    ? { ok: true, match: match.data }
    : { ok: false, error: "Maç verisi beklenen sınırların dışında." };
}

const isPremier = (raw: RawMatch): boolean =>
  norm(raw.metadata.queue?.id ?? raw.metadata.queue?.name).includes("premier") ||
  raw.teams.some((t) => Boolean(t.premier_roster?.name));

function winMethod(result?: string | null): WinMethod | undefined {
  const r = norm(result);
  if (r.startsWith("elim")) return "elimination";
  if (r.startsWith("defuse")) return "defuse";
  if (r.startsWith("deton")) return "detonation";
  // Süre bittiğinde API sonuç alanını boş gönderir.
  return result === "" ? "time" : undefined;
}

/** Her round'un kill listesi; round numarası API'de 0'dan başlar. */
function groupKills(raw: RawMatch): Kill[][] {
  const groups: Kill[][] = raw.rounds.map(() => []);
  for (const k of raw.kills) {
    const victim = k.victim?.puuid;
    const group = groups[k.round ?? -1];
    if (!victim || !group) continue;
    const killer = k.killer?.puuid ?? null;
    group.push({
      // Zamanı bilinmeyen kill sona yazılır; ilk kill ya da takas sayılamaz
      timeMs: k.time_in_round_in_ms ?? Infinity,
      // Spike ve benzeri ölümlerde API katil olarak ölenin kendisini yazar.
      killer: killer === victim ? null : killer,
      victim,
      spike: norm(k.weapon?.type) === "bomb" || undefined,
      assistants: k.assistants.flatMap((a) => (a.puuid ? [a.puuid] : [])),
    });
  }
  return groups;
}

// ── Taraflar ──

const sideOf = (attacker: string, us: string): Side => (attacker === us ? "attack" : "defense");

const plantTeam = (r: RawRound): string | null =>
  r.plant?.player?.team ?? r.plant?.player?.team_id ?? null;

/**
 * Her roundda hangi takımın saldırdığı.
 *
 * Kesin kanıt iki yerden gelir: kazananın rolü ve spike'ı kuran takım. Kanıtsız
 * roundlar yarının geri kalanından doldurulur. Uzatmada taraf ilk yarıdan
 * çıkarılamaz: Premier'da 12'ye önce ulaşan takım tarafını seçer. Uzatmada her
 * round taraf değiştiği için tek bir kanıt hepsini belirler; kanıt yoksa boş kalır.
 */
export function attackersByRound(
  rounds: readonly RawRound[],
  [a, b]: readonly [string, string]
): (string | null)[] {
  const other = (t: string) => (t === a ? b : a);
  const known = rounds.map((r) => {
    const role = norm(r.winning_team_role);
    if (r.winning_team === a || r.winning_team === b) {
      if (role.startsWith("att")) return r.winning_team;
      if (role.startsWith("def")) return other(r.winning_team);
    }
    const planter = plantTeam(r);
    return planter === a || planter === b ? planter : null;
  });

  // Kanıtların çoğunluğuna göre ilk yarıyı ve uzatmanın ilk roundunu saldıran takım
  const vote = (from: number, to: number, flips: (i: number) => boolean): string | null => {
    let score = 0;
    known.slice(from, to).forEach((team, k) => {
      if (team) score += (flips(from + k) ? other(team) : team) === a ? 1 : -1;
    });
    return score === 0 ? null : score > 0 ? a : b;
  };
  const regular = vote(0, 24, (i) => i >= 12) ?? [a, b].find((t) => norm(t) === "red") ?? null;
  const overtime = vote(24, rounds.length, (i) => i % 2 === 1);

  return rounds.map((_, i) => {
    if (known[i]) return known[i];
    const base = i < 24 ? regular : overtime;
    if (!base) return null;
    return (i < 24 ? i >= 12 : i % 2 === 1) ? other(base) : base;
  });
}

/** Süre dolduktan ya da rakip elendikten sonra kurulan spike round'u etkilemez. */
function plantWasLive(r: RawRound, kills: readonly Kill[], raw: RawMatch): boolean {
  const method = winMethod(r.result);
  if (method === "time") return false;
  // Çözüldü ya da patladıysa kesin geçerlidir; dirilen oyuncular sayımı yanıltır
  if (method === "defuse" || method === "detonation") return true;
  const at = r.plant?.round_time_in_ms;
  const planter = plantTeam(r);
  if (at === undefined || at === null || !planter) return true;
  const enemies = new Set(raw.players.filter((p) => p.team_id !== planter).map((p) => p.puuid));
  for (const k of kills) if (k.timeMs <= at) enemies.delete(k.victim);
  return enemies.size > 0;
}

// ── Ekonomi ──

/**
 * Oyuncu başına ortalama ekipman değeri. vlr.gg'nin takım sınırlarının (10.000 ve
 * 18.000 kredi) beşte biri.
 */
export const BUY_LIMITS = { eco: 2_000, full: 3_600 } as const;

function classifyBuy(
  r: RawRound,
  index: number,
  team: string,
  teamOf: ReadonlyMap<string, string>
): BuyType | undefined {
  if (index === 0 || index === 12) return "pistol";
  const values = r.stats.flatMap((s) => {
    const v = s.economy?.loadout_value;
    return typeof v === "number" && teamOf.get(s.player?.puuid ?? "") === team ? [v] : [];
  });
  if (values.length === 0) return undefined;
  const average = values.reduce((sum, v) => sum + v, 0) / values.length;
  return average < BUY_LIMITS.eco ? "eco" : average < BUY_LIMITS.full ? "force" : "full";
}

// ── Oyuncular ──

const SPIKE_TIMER_MS = 45_000;

function endOf(r: RawRound): number | undefined {
  if (r.defuse?.round_time_in_ms) return r.defuse.round_time_in_ms;
  const planted = r.plant?.round_time_in_ms;
  return winMethod(r.result) === "detonation" && planted ? planted + SPIKE_TIMER_MS : undefined;
}

function playerStats(
  raw: RawMatch,
  side: string,
  kills: readonly Kill[][],
  scoreRounds: number,
  playerIds: ReadonlyMap<string, string>
): PlayerMatchStats[] {
  const timeline: TimelineRound[] = raw.rounds.map((r, i) => ({
    winner: r.winning_team ?? "",
    kills: kills[i],
    endMs: endOf(r),
  }));
  const played = timeline.length || scoreRounds;
  const derived = kills.some((k) => k.length > 0)
    ? deriveStats(
        raw.players.flatMap((p) => (p.puuid && p.team_id ? [{ id: p.puuid, team: p.team_id }] : [])),
        timeline
      )
    : null;

  const damage = enemyDamage(raw);

  return raw.players
    .filter((p) => p.team_id === side && p.puuid)
    .map((p) => {
      const s = p.stats;
      const d = derived?.get(p.puuid!);
      const dealt = damage?.get(p.puuid!) ?? s?.damage?.dealt;
      const shots = (s?.headshots ?? 0) + (s?.bodyshots ?? 0) + (s?.legshots ?? 0);
      return {
        playerId: playerIds.get(p.puuid!) ?? (p.name ? `guest:${p.name}#${p.tag ?? ""}` : `guest:${p.puuid}`),
        agent: p.agent?.name ?? undefined,
        kills: s?.kills ?? 0,
        deaths: s?.deaths ?? 0,
        assists: s?.assists ?? 0,
        acs: typeof s?.score === "number" ? Math.round(s.score / played) : undefined,
        adr: typeof dealt === "number" ? round1(dealt / played) : undefined,
        hsPct: shots > 0 ? round1(((s?.headshots ?? 0) / shots) * 100) : undefined,
        kastPct: d ? round1((d.kastRounds / played) * 100) : undefined,
        firstKills: d?.firstKills,
        firstDeaths: d?.firstDeaths,
        tradedDeaths: d?.tradedDeaths,
        tradeKills: d?.tradeKills,
        clutchAttempts: d?.clutchAttempts,
        clutchWins: d?.clutchWins,
        clutchExpected: d && Math.round(d.clutchExpected * 100) / 100,
        multikills: d?.multikills,
        creditsSpent: p.economy?.spent?.overall ?? undefined,
      };
    });
}

/**
 * Yalnızca rakibe verilen hasar. Toplam hasar alanı takım arkadaşına ve kendine
 * verileni de içerir; spike ise 999 hasarlık bir olay yazar. Olay listesi yoksa null.
 */
function enemyDamage(raw: RawMatch): Map<string, number> | null {
  const teamOf = new Map(raw.players.map((p) => [p.puuid, p.team_id]));
  const total = new Map<string, number>();
  let seen = false;
  for (const r of raw.rounds) {
    for (const s of r.stats) {
      const from = s.player?.puuid;
      if (!from || !s.damage_events) continue;
      seen ||= s.damage_events.length > 0;
      const dealt = s.damage_events
        .filter((e) => e.player?.puuid && teamOf.get(e.player.puuid) !== teamOf.get(from))
        .reduce((sum, e) => sum + (e.damage ?? 0), 0);
      total.set(from, (total.get(from) ?? 0) + dealt);
    }
  }
  return seen ? total : null;
}

const round1 = (v: number) => Math.round(v * 10) / 10;
