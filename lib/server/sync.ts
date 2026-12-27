// Premier maç geçmişini indirip kaydeder. Kendi takımınız ve rakipler için aynı.
import { ApiError, type HenrikClient, type PremierTeamHit } from "../henrikdev/client";
import {
  IMPORT_VERSION,
  findSide,
  playersOf,
  premierTeamOf,
  readRemoteMatch,
  toMatch,
  type ParsedPlayer,
  type PremierIdentity,
  type RemoteMatch,
} from "../henrikdev/parse-match";
import { guessRole, type Region } from "../domain/game";
import type { Player, Team } from "../domain/types";
import { getTeam, listMatches, newId, saveMatch, updateDb } from "./store";

/** Ücretsiz anahtar dakikada 30 istek yapabilir; her maç 1-2 istek harcar. */
const MATCHES_PER_RUN = 10;
const SCAN_PER_RUN = 15;
const SCAN_PAGES = 5;
const MAX_ATTEMPTS = 3;

export interface SyncReport {
  added: number;
  /** Hesaplama düzeldiği için yeniden indirilen eski maçlar. */
  updated: number;
  alreadySaved: number;
  /** Bu çalıştırmaya sığmayan maçlar; yeniden çalıştırınca devam eder. */
  remaining: number;
  failed: { id: string; reason: string }[];
  playersAdded: string[];
  /** Oyuncu taramasında başka bir takımla oynanan maçlar. */
  otherTeams: { name: string; matches: number }[];
  /** Yarıda kaldıysa nedeni; kalan maçlar sonraki çalıştırmada alınır. */
  interrupted?: string;
  /** İstek sınırı dolduysa kaç saniye beklenmeli. */
  retryAfter?: number;
}

const emptyReport = (): SyncReport => ({
  added: 0,
  updated: 0,
  alreadySaved: 0,
  remaining: 0,
  failed: [],
  playersAdded: [],
  otherTeams: [],
});

export class SyncError extends Error {}

const norm = (s?: string) => (s ?? "").trim().toLocaleLowerCase("en");

// ─── Aynı takım için tek senkron ───────────────────────────────────────────

const running = new Map<string, { kind: string; job: Promise<SyncReport> }>();

/** İki sekmeden aynı anda başlatılan senkron, sürmekte olana bağlanır. */
function once(teamId: string, kind: string, start: () => Promise<SyncReport>): Promise<SyncReport> {
  const current = running.get(teamId);
  if (current?.kind === kind) return current.job;
  if (current)
    return Promise.reject(new SyncError("Bu takım için başka bir güncelleme sürüyor. Bitince yeniden deneyin."));
  const job = start().finally(() => running.delete(teamId));
  running.set(teamId, { kind, job });
  return job;
}

// ─── Takım bulma ───────────────────────────────────────────────────────────

export interface FoundTeam {
  name: string;
  tag: string;
  division?: number;
  /** Aynı takımın sezonluk kayıtları. */
  ids: string[];
}

/**
 * Adı birebir eşleşen takımı bulur. Aynı adı taşıyan farklı takımlar varsa
 * seçim yapmaz, hangi etiketlerin bulunduğunu söyler: yanlış takımın maçlarını
 * sessizce indirmek en kötü sonuçtur.
 */
export async function findPremierTeam(
  client: HenrikClient,
  region: Region,
  name: string,
  tag?: string
): Promise<FoundTeam> {
  let hits: PremierTeamHit[];
  try {
    hits = await client.searchTeams(name, tag);
  } catch (e) {
    if (!(e instanceof ApiError) || e.kind !== "not-found") throw e;
    hits = [];
  }
  const exact = hits.filter(
    (t) =>
      norm(t.name) === norm(name) &&
      (!tag || norm(t.tag) === norm(tag)) &&
      (!t.affinity || t.affinity === region)
  );
  const label = tag ? `${name}#${tag}` : name;
  if (exact.length === 0) {
    const near = [...new Set(hits.map((t) => `${t.name}#${t.tag}`))].slice(0, 5);
    throw new SyncError(
      `"${label}" adında bir Premier takımı bulunamadı.` +
        (near.length > 0
          ? ` Benzer takımlar: ${near.join(", ")}.`
          : " Adı oyundakiyle birebir aynı yazın ve bölgeyi kontrol edin.")
    );
  }
  const tags = [...new Set(exact.map((t) => t.tag.toUpperCase()))];
  if (tags.length > 1)
    throw new SyncError(
      `"${name}" adında birden fazla takım var. Etiketi de yazın: ${tags.slice(0, 8).join(", ")}.`
    );
  const [first] = exact;
  return {
    name: first.name,
    tag: first.tag,
    division: first.division,
    ids: [...new Set(exact.map((t) => t.id))],
  };
}

// ─── Takım geçmişi ─────────────────────────────────────────────────────────

export function syncTeam(client: HenrikClient, teamId: string, found: FoundTeam) {
  return once(teamId, "team", async () => {
    const ids: string[] = [];
    for (const id of found.ids) {
      try {
        ids.push(...(await client.teamMatchIds(id)));
      } catch (e) {
        // Yeni kayıtlı takımın henüz geçmişi olmayabilir
        if (!(e instanceof ApiError) || e.kind !== "not-found") throw e;
      }
    }
    return importMatches(client, teamId, [...new Set(ids)], MATCHES_PER_RUN, () => found);
  });
}

// ─── Oyuncu geçmişi ────────────────────────────────────────────────────────

/**
 * Premier araması yalnızca bu sezonun takımlarını görür. Eski sezonların maçları,
 * o takımda oynamış birinin kayıtlı maçlarından bulunur.
 */
export function syncFromPlayer(
  client: HenrikClient,
  team: Team,
  riotName: string,
  riotTag: string
) {
  return once(team.id, `player:${norm(riotName)}#${norm(riotTag)}`, async () => {
    const ids: string[] = [];
    let cut: ApiError | null = null;
    for (let page = 1; page <= SCAN_PAGES; page++) {
      let batch: string[];
      try {
        batch = await client.playerMatchIds(riotName, riotTag, page);
      } catch (e) {
        if (!(e instanceof ApiError)) throw e;
        if (e.kind === "not-found" && page === 1)
          throw new SyncError(
            `"${riotName}#${riotTag}" bulunamadı. Riot ID'yi oyundakiyle birebir aynı yazın.`
          );
        // İlk sayfa hiç alınamadıysa "maç yok" demek yanlış olur
        if (page === 1 || e.kind === "auth") throw e;
        if (e.kind !== "not-found") cut = e;
        break;
      }
      ids.push(...batch);
      if (batch.length === 0) break;
    }
    if (ids.length === 0)
      throw new SyncError(
        "Bu oyuncunun kayıtlı Premier maçı yok. HenrikDev yalnızca daha önce sorgulanmış maçları saklar."
      );

    // Etiket biliniyorsa aynı adlı başka bir takımın maçları karışmaz
    const identity: PremierIdentity = {
      name: team.premierName ?? team.name,
      tag: team.premierName ? team.premierTag : (team.premierTag ?? team.tag),
    };
    const report = await importMatches(client, team.id, [...new Set(ids)], SCAN_PER_RUN, (match, report) => {
      if (findSide(match, identity)) return identity;
      const played = premierTeamOf(match, riotName, riotTag);
      if (!played) return null;
      const label = played.tag ? `${played.name}#${played.tag}` : played.name;
      const seen = report.otherTeams.find((t) => t.name === label);
      if (seen) seen.matches += 1;
      else report.otherTeams.push({ name: label, matches: 1 });
      return "other-team";
    });
    return cut && !report.interrupted
      ? { ...report, interrupted: cut.message, retryAfter: cut.retryAfter }
      : report;
  });
}

// ─── İndirme döngüsü ───────────────────────────────────────────────────────

type Identify = (
  match: RemoteMatch,
  report: SyncReport
) => PremierIdentity | "other-team" | null;

async function importMatches(
  client: HenrikClient,
  teamId: string,
  ids: readonly string[],
  limit: number,
  identify: Identify
): Promise<SyncReport> {
  const report = emptyReport();
  const team = getTeam(teamId);
  if (!team) throw new SyncError("Takım bulunamadı.");

  const current = new Set(
    listMatches(teamId)
      .filter((m) => (m.importVersion ?? 0) >= IMPORT_VERSION)
      .map((m) => m.sourceMatchId)
  );
  const skip = new Set([...(team.ignoredMatches ?? []), ...(team.scanCache ?? [])]);
  const attempts = team.failedMatches ?? {};
  // Hep hata veren maçlar sıranın sonuna gider ve birkaç denemeden sonra bırakılır;
  // yoksa arkalarındaki maçlara hiç sıra gelmez.
  const queue = ids
    .filter((id) => !current.has(id) && !skip.has(id) && (attempts[id] ?? 0) < MAX_ATTEMPTS)
    .sort((a, b) => (attempts[a] ?? 0) - (attempts[b] ?? 0));
  report.alreadySaved = ids.filter((id) => current.has(id)).length;

  let done = 0;
  for (const id of queue.slice(0, limit)) {
    let reason: string | null = null;
    let matchIsBroken = true;
    try {
      const match = readRemoteMatch(await client.match(id));
      if (!match) reason = "Maç verisi okunamadı.";
      else {
        const identity = identify(match, report);
        if (identity === "other-team") bookkeeping(teamId, (t) => remember(t, id));
        else if (!identity) reason = "Maçta takım bilgisi yok.";
        else reason = await importOne(client, teamId, match, identity, report);
      }
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.stopsSync) return stopped(report, e, queue.length - done);
      reason = e.kind === "not-found" ? "Maç HenrikDev'de bulunamadı." : e.message;
      // Sunucu arızası maçın suçu değildir, deneme hakkından düşülmez
      matchIsBroken = e.kind !== "server";
    }
    if (reason) report.failed.push({ id, reason });
    if (reason ? matchIsBroken : attempts[id])
      bookkeeping(teamId, (t) => {
        const { [id]: tries = 0, ...others } = t.failedMatches ?? {};
        t.failedMatches = reason ? { ...others, [id]: tries + 1 } : others;
      });
    done += 1;
  }
  report.remaining = queue.length - done;
  return report;
}

function stopped(report: SyncReport, e: ApiError, remaining: number): SyncReport {
  // Hiçbir maç inmeden bağlantı koptuysa bu bir rapor değil, hatadır
  if (e.kind === "auth" || (e.kind === "network" && report.added + report.updated === 0)) throw e;
  return { ...report, remaining, interrupted: e.message, retryAfter: e.retryAfter };
}

const remember = (t: Team, id: string) => {
  t.scanCache = [...(t.scanCache ?? []), id].slice(-1000);
};

/** Senkron sürerken takım silinmiş olabilir; o durumda sessizce geçilir. */
function bookkeeping(teamId: string, change: (t: Team) => void): void {
  updateDb((db) => {
    const team = db.teams.find((t) => t.id === teamId);
    if (team) change(team);
  });
}

async function importOne(
  client: HenrikClient,
  teamId: string,
  remote: RemoteMatch,
  identity: PremierIdentity,
  report: SyncReport
): Promise<string | null> {
  const side = findSide(remote, identity);
  if (!side) return `Maçta "${identity.name}" takımı bulunamadı.`;

  // Önce maç okunabiliyor mu bakılır; okunamayan maç kadroya oyuncu eklemesin
  const draft = toMatch(remote, side, teamId, new Map());
  if (!draft.ok) return draft.error;

  const players = await withNames(client, teamId, playersOf(remote, side));
  if (!getTeam(teamId)) throw new SyncError("Takım senkron sırasında silindi.");
  const { ids, added } = mergeRoster(teamId, players, draft.match.date);

  const parsed = toMatch(remote, side, teamId, ids);
  if (!parsed.ok) return parsed.error;
  const outcome = saveMatch(parsed.match);
  if (outcome === "added") report.added += 1;
  else if (outcome === "updated") report.updated += 1;
  else report.alreadySaved += 1;
  report.playersAdded.push(...added);
  refreshGuesses(teamId);
  return null;
}

/** API oyuncu adını boş gönderdiyse ve oyuncuyu tanımıyorsak adını ayrıca sorar. */
async function withNames(
  client: HenrikClient,
  teamId: string,
  players: ParsedPlayer[]
): Promise<ParsedPlayer[]> {
  const known = new Set(getTeam(teamId)?.players.map((p) => p.puuid));
  const result: ParsedPlayer[] = [];
  for (const p of players) {
    if (p.name || known.has(p.puuid)) {
      result.push(p);
      continue;
    }
    try {
      result.push({ ...p, ...(await client.accountName(p.puuid)) });
    } catch (e) {
      if (e instanceof ApiError && e.stopsSync) throw e;
      result.push(p);
    }
  }
  return result;
}

/**
 * Maçta oynayanları kadroyla eşleştirir: önce değişmeyen puuid, sonra ad ve
 * etiket. Yeni oyuncular eklenir; elle girilmiş bilgiler değiştirilmez. Riot adı,
 * oyuncunun kendi son maçından alınır: eski maçlarda eski adı yazar.
 */
export function mergeRoster(
  teamId: string,
  players: readonly ParsedPlayer[],
  matchDate: string
): { ids: Map<string, string>; added: string[] } {
  return updateDb((db) => {
    const ids = new Map<string, string>();
    const added: string[] = [];
    const team = db.teams.find((t) => t.id === teamId);
    if (!team) return { ids, added };

    for (const p of players) {
      let player: Player | undefined =
        team.players.find((x) => x.puuid === p.puuid) ??
        team.players.find(
          (x) =>
            !x.puuid &&
            p.name !== undefined &&
            norm(x.name) === norm(p.name) &&
            (!x.tag || !p.tag || norm(x.tag) === norm(p.tag))
        );
      if (!player) {
        player = {
          id: newId("pl"),
          name: p.name ?? `Oyuncu ${team.players.length + 1}`,
          tag: p.tag,
          role: guessRole([p.agent]),
          roleGuessed: true,
          agentPool: [],
        };
        team.players.push(player);
        added.push(player.name);
      }
      player.puuid = p.puuid;
      const { id } = player;
      const lastPlayed = db.matches
        .filter((m) => m.teamId === teamId && m.playerStats.some((s) => s.playerId === id))
        .reduce((last, m) => (m.date > last ? m.date : last), "");
      if (p.name && !player.nameEdited && matchDate >= lastPlayed) {
        player.name = p.name;
        player.tag = p.tag ?? player.tag;
      }
      if (p.agent && !player.agentPool.includes(p.agent)) player.agentPool.push(p.agent);
      ids.set(p.puuid, player.id);
    }
    return { ids, added };
  });
}

/** Kullanıcının seçmediği rolleri, oynanan bütün maçlara bakarak yeniler. */
function refreshGuesses(teamId: string): void {
  updateDb((db) => {
    const team = db.teams.find((t) => t.id === teamId);
    if (!team) return;
    const matches = db.matches.filter((m) => m.teamId === teamId);
    for (const player of team.players) {
      if (!player.roleGuessed) continue;
      const agents = matches.flatMap((m) =>
        m.playerStats.filter((s) => s.playerId === player.id).map((s) => s.agent)
      );
      if (agents.length > 0) player.role = guessRole(agents);
    }
  });
}
