/* eslint-disable @typescript-eslint/no-explicit-any */
// Ortak senkron motoru: bir Premier takımının (kendi takımınız VEYA scouting
// rakibi) maç geçmişini çekip kanonik modele aktarır. Kadro boşsa ilk maçtan
// otomatik kurulur; roller ajandan tahmin edilir (kullanıcı düzeltebilir).
import { extractOurPlayers, importHenrikMatch } from "./adapters/henrikdev";
import { guessRoleFromAgent } from "./agent-roles";
import { readSettings } from "./settings";
import { addMatch, getTeam, listMatches, upsertTeam } from "./store";

export const HENRIK_API = "https://api.henrikdev.xyz";
const MAX_PER_SYNC = 10; // rate limit dostu (basic key: 30 istek/dk)

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SyncSummary {
  ok: boolean;
  error?: string;
  imported: number;
  skipped: number;   // zaten kayıtlı olanlar
  deferred: number;  // rate limit sınırına takılıp bu sefere sığmayanlar
  failed: { id: string; error: string }[];
  rosterAdded: string[]; // bu senkronda kadroya otomatik eklenen oyuncular
  message?: string;
}

const fail = (error: string): SyncSummary => ({
  ok: false, error, imported: 0, skipped: 0, deferred: 0, failed: [], rosterAdded: [],
});

const normStr = (x: unknown) => String(x ?? "").trim().toLowerCase();

// Tek maçı içe aktarır: kadro uzlaştırması (yeni oyuncu ekle, ajan havuzu
// biriktir, elle atanmış role dokunma) + kanonik modele çeviri + kayıt.
async function importRawMatch(
  raw: any,
  teamId: string,
  impOpts: { premierName: string; premierTag?: string },
  rosterAdded: string[]
): Promise<{ ok: boolean; error?: string }> {
  let roster = getTeam(teamId)?.players ?? [];
  const ours = extractOurPlayers(raw, impOpts);
  if (ours && ours.length >= 3) {
    const fresh = getTeam(teamId)!;
    let changed = false;
    for (const p of ours) {
      const existing = fresh.players.find(
        (x) =>
          normStr(x.name) === normStr(p.name) &&
          (!x.tag || !p.tag || normStr(x.tag) === normStr(p.tag))
      );
      if (!existing) {
        fresh.players.push({
          id: `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          name: p.name,
          tag: p.tag || undefined,
          role: guessRoleFromAgent(p.agent),
          agentPool: p.agent ? [p.agent] : [],
        });
        rosterAdded.push(p.name);
        changed = true;
      } else {
        if (p.agent && !existing.agentPool.includes(p.agent)) {
          existing.agentPool.push(p.agent);
          changed = true;
        }
        if (!existing.tag && p.tag) {
          existing.tag = p.tag;
          changed = true;
        }
      }
    }
    if (changed) upsertTeam(fresh);
    roster = fresh.players;
  }

  const result = importHenrikMatch(raw, teamId, roster, impOpts);
  if (!result.ok || !result.match) return { ok: false, error: result.error ?? "bilinmeyen hata" };
  const added = addMatch(result.match);
  if (!added.ok) return { ok: false, error: added.reason ?? "kayıt hatası" };
  return { ok: true };
}

export async function syncPremierTeam(opts: {
  teamId: string;            // bizim veritabanımızdaki takım kaydı
  premierName: string;       // oyun içi Premier takım adı (taraf tespiti için)
  premierTag?: string;
  historyTeamIds?: string[]; // HenrikDev premier team id'leri — Premier'da her
                             // sezon yeni kayıt açıldığı için aynı isim birden
                             // fazla id'ye sahip olabilir; hepsi taranır.
}): Promise<SyncSummary> {
  const s = readSettings();
  if (!s.henrikApiKey)
    return fail("API anahtarı kayıtlı değil — Takım sayfasındaki senkron ayarlarına ekleyin.");
  const H = { Authorization: s.henrikApiKey };

  const histUrls =
    opts.historyTeamIds && opts.historyTeamIds.length > 0
      ? opts.historyTeamIds.map(
          (id) => `${HENRIK_API}/valorant/v1/premier/${encodeURIComponent(id)}/history`
        )
      : [
          `${HENRIK_API}/valorant/v1/premier/${encodeURIComponent(opts.premierName)}/${encodeURIComponent(opts.premierTag ?? "")}/history`,
        ];

  const idSet = new Set<string>();
  const ids: string[] = [];
  let firstError: string | null = null;
  let anySuccess = false;

  for (const [i, histUrl] of histUrls.entries()) {
    if (i > 0) await sleep(300);
    let histRes: Response;
    try {
      histRes = await fetch(histUrl, { headers: H, cache: "no-store" });
    } catch (e) {
      firstError ??= `HenrikDev API'sine ulaşılamadı: ${e instanceof Error ? e.message : "ağ hatası"}`;
      continue;
    }
    if (histRes.status === 401 || histRes.status === 403)
      return fail("API anahtarı reddedildi (401/403) — anahtarı kontrol edin.");
    if (histRes.status === 404) {
      firstError ??= `Premier takımı bulunamadı: "${opts.premierName}#${opts.premierTag ?? ""}". Oyun içi adla birebir aynı yazın.`;
      continue;
    }
    if (!histRes.ok) {
      firstError ??= `Maç geçmişi alınamadı: HTTP ${histRes.status}`;
      continue;
    }
    anySuccess = true;
    const hist: any = await histRes.json();
    const rawList: any[] =
      hist?.data?.league_matches ?? hist?.data?.matches ?? (Array.isArray(hist?.data) ? hist.data : []);
    for (const x of rawList) {
      const id = String(x?.id ?? x?.match_id ?? x ?? "");
      if (id && id !== "null" && id !== "undefined" && !idSet.has(id)) {
        idSet.add(id);
        ids.push(id);
      }
    }
  }

  if (!anySuccess) return fail(firstError ?? "Maç geçmişi alınamadı.");

  if (ids.length === 0)
    return {
      ok: true, imported: 0, skipped: 0, deferred: 0, failed: [], rosterAdded: [],
      message: "Premier geçmişinde maç görünmüyor (sezon başı olabilir).",
    };

  const existing = new Set(
    listMatches(opts.teamId).map((m) => m.sourceMatchId).filter(Boolean)
  );
  const notExisting = ids.filter((id) => !existing.has(id));
  const newIds = notExisting.slice(0, MAX_PER_SYNC);
  const skipped = ids.length - notExisting.length;
  const deferred = notExisting.length - newIds.length;

  const impOpts = { premierName: opts.premierName, premierTag: opts.premierTag };
  let imported = 0;
  const rosterAdded: string[] = [];
  const failed: { id: string; error: string }[] = [];

  for (const [i, matchId] of newIds.entries()) {
    if (i > 0) await sleep(300);
    let raw: any;
    try {
      const r = await fetch(
        `${HENRIK_API}/valorant/v4/match/${encodeURIComponent(s.region ?? "eu")}/${encodeURIComponent(matchId)}`,
        { headers: H, cache: "no-store" }
      );
      if (!r.ok) {
        failed.push({ id: matchId, error: `HTTP ${r.status}` });
        continue;
      }
      raw = await r.json();
    } catch (e) {
      failed.push({ id: matchId, error: e instanceof Error ? e.message : "ağ hatası" });
      continue;
    }

    const res = await importRawMatch(raw, opts.teamId, impOpts, rosterAdded);
    if (!res.ok) {
      failed.push({ id: matchId, error: res.error ?? "bilinmeyen hata" });
      continue;
    }
    imported += 1;
  }

  return {
    ok: true, imported, skipped, deferred, failed, rosterAdded,
    message:
      imported === 0 && failed.length === 0 && deferred === 0
        ? "Yeni maç yok — her şey güncel."
        : undefined,
  };
}

// ─── Oyuncu üzerinden geçmiş çekme ─────────────────────────────────────────
// Premier araması yalnızca AKTİF kayıtlı takımları görür; bu sezon kayıt
// olmamış eski bir takımın maçlarına tek yol, o takımda oynamış bir oyuncunun
// kayıtlı maç geçmişidir. Oyuncunun premier maçları taranır, premier_roster
// adı hedef takımla eşleşenler içe aktarılır. Eşleşme olmazsa görülen takım
// adları raporlanır — kullanıcı Premier adını buna göre düzeltir.

export interface PlayerSyncSummary extends SyncSummary {
  otherTeamMatches: number;   // oyuncunun başka takımlarla oynadığı maçlar (atlandı)
  namesFound: string[];       // geçmişte görülen premier takım adları (ad düzeltme için)
}

export async function syncFromPlayerHistory(opts: {
  teamId: string;
  teamPremierName: string; // eşleşme aranan takım adı (büyük/küçük harf duyarsız)
  riotName: string;
  riotTag: string;
}): Promise<PlayerSyncSummary> {
  const empty = { otherTeamMatches: 0, namesFound: [] as string[] };
  const s = readSettings();
  if (!s.henrikApiKey)
    return { ...fail("API anahtarı kayıtlı değil — Takım sayfasındaki senkron ayarlarına ekleyin."), ...empty };
  const H = { Authorization: s.henrikApiKey };
  const region = encodeURIComponent(s.region ?? "eu");

  // Oyuncunun kayıtlı premier maçları (sayfalı)
  const candidates: string[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= 5; page++) {
    if (page > 1) await sleep(300);
    let res: Response;
    try {
      res = await fetch(
        `${HENRIK_API}/valorant/v1/stored-matches/${region}/${encodeURIComponent(opts.riotName)}/${encodeURIComponent(opts.riotTag)}?mode=premier&size=25&page=${page}`,
        { headers: H, cache: "no-store" }
      );
    } catch (e) {
      return { ...fail(`HenrikDev API'sine ulaşılamadı: ${e instanceof Error ? e.message : "ağ hatası"}`), ...empty };
    }
    if (res.status === 404)
      return { ...fail(`Oyuncu bulunamadı: "${opts.riotName}#${opts.riotTag}". Riot ID'yi oyun içindekiyle birebir yazın.`), ...empty };
    if (res.status === 401 || res.status === 403)
      return { ...fail("API anahtarı reddedildi (401/403)."), ...empty };
    if (res.status === 429) break; // elimizdekiyle devam
    if (!res.ok)
      return { ...fail(`Oyuncu geçmişi alınamadı: HTTP ${res.status}`), ...empty };
    const j: any = await res.json();
    const list: any[] = Array.isArray(j?.data) ? j.data : [];
    if (list.length === 0) break;
    for (const e of list) {
      const id = String(e?.meta?.id ?? e?.id ?? "");
      if (id && id !== "null" && !seen.has(id)) {
        seen.add(id);
        candidates.push(id);
      }
    }
  }

  if (candidates.length === 0)
    return {
      ok: true, imported: 0, skipped: 0, deferred: 0, failed: [], rosterAdded: [], ...empty,
      message: "Bu oyuncunun kayıtlı Premier maçı bulunamadı. Not: HenrikDev yalnızca daha önce sorgulanmış maçları saklar — eski maçlar hiç sorgulanmadıysa erişilemeyebilir.",
    };

  const existing = new Set(
    listMatches(opts.teamId).map((m) => m.sourceMatchId).filter(Boolean)
  );
  // Daha önce "bu takıma ait değil" çıkanlar tekrar taranmaz (tarama önbelleği)
  const cached = new Set(getTeam(opts.teamId)?.scanCache ?? []);
  const notExisting = candidates.filter((id) => !existing.has(id) && !cached.has(id));
  const skipped = candidates.length - notExisting.length;
  const toProcess = notExisting.slice(0, 15);
  const deferred = notExisting.length - toProcess.length;

  let imported = 0;
  let otherTeamMatches = 0;
  const namesFound = new Set<string>();
  const rosterAdded: string[] = [];
  const failed: { id: string; error: string }[] = [];
  const newNonMatching: string[] = [];

  for (const [i, matchId] of toProcess.entries()) {
    if (i > 0) await sleep(300);
    let raw: any;
    try {
      const r = await fetch(
        `${HENRIK_API}/valorant/v4/match/${region}/${encodeURIComponent(matchId)}`,
        { headers: H, cache: "no-store" }
      );
      if (!r.ok) {
        failed.push({ id: matchId, error: `HTTP ${r.status}` });
        continue;
      }
      raw = await r.json();
    } catch (e) {
      failed.push({ id: matchId, error: e instanceof Error ? e.message : "ağ hatası" });
      continue;
    }

    // Oyuncunun bu maçta OYNADIĞI taraf hangisi? Yalnızca kendi takımı
    // raporlanır (rakipler değil) — ad düzeltme önerisi böylece net olur.
    const teams: any[] = raw?.data?.teams ?? [];
    const players: any[] = raw?.data?.players ?? [];
    const gamePlayer = players.find(
      (p) =>
        normStr(p?.name) === normStr(opts.riotName) &&
        normStr(p?.tag) === normStr(opts.riotTag)
    );
    const playerSide = gamePlayer ? String(gamePlayer.team_id ?? gamePlayer.team ?? "") : null;

    let matched: { name: string; tag?: string } | null = null;
    for (const t of teams) {
      const pr = t?.premier_roster ?? t?.roster;
      if (!pr?.name) continue;
      const isPlayerTeam = playerSide !== null && String(t?.team_id) === playerSide;
      if (isPlayerTeam || playerSide === null)
        namesFound.add(`${pr.name}${pr.tag ? `#${pr.tag}` : ""}`);
      if (normStr(pr.name) === normStr(opts.teamPremierName))
        matched = { name: String(pr.name), tag: pr.tag ? String(pr.tag) : undefined };
    }
    if (!matched) {
      otherTeamMatches += 1;
      newNonMatching.push(matchId);
      continue;
    }

    const res = await importRawMatch(
      raw,
      opts.teamId,
      { premierName: matched.name, premierTag: matched.tag },
      rosterAdded
    );
    if (!res.ok) {
      failed.push({ id: matchId, error: res.error ?? "bilinmeyen hata" });
      continue;
    }
    imported += 1;
  }

  // Önbelleği kalıcılaştır (son 300 kayıt)
  if (newNonMatching.length > 0) {
    const fresh = getTeam(opts.teamId);
    if (fresh) {
      fresh.scanCache = [...(fresh.scanCache ?? []), ...newNonMatching].slice(-300);
      upsertTeam(fresh);
    }
  }

  let message: string | undefined;
  if (imported === 0 && otherTeamMatches > 0)
    message = `"${opts.teamPremierName}" adıyla eşleşen maç yok. Bu oyuncunun oynadığı takımlar: ${[...namesFound].slice(0, 8).join(", ")} — Premier adını bunlardan biriyle düzeltip tekrar deneyin.`;
  else if (imported === 0 && failed.length === 0 && deferred === 0)
    message = "Yeni maç yok — her şey güncel.";

  return {
    ok: true, imported, skipped, deferred, failed, rosterAdded,
    otherTeamMatches, namesFound: [...namesFound], message,
  };
}

// Premier takım arama. Premier'da takımlar her sezon yeniden kaydolduğu için
// aynı isim#tag birden fazla kayda (sezona) sahip olabilir — HEPSİ döner;
// senkron tüm kayıtların geçmişini tarayarak eski sezon maçlarını da getirir.
export async function searchPremierTeams(
  name: string,
  tag?: string
): Promise<
  | { ok: true; teams: { id: string; name: string; tag: string }[] }
  | { ok: false; error: string }
> {
  const s = readSettings();
  if (!s.henrikApiKey) return { ok: false, error: "API anahtarı kayıtlı değil." };

  const params = new URLSearchParams({ name });
  if (tag) params.set("tag", tag);
  let res: Response;
  try {
    res = await fetch(`${HENRIK_API}/valorant/v1/premier/search?${params}`, {
      headers: { Authorization: s.henrikApiKey },
      cache: "no-store",
    });
  } catch (e) {
    return { ok: false, error: `Aramaya ulaşılamadı: ${e instanceof Error ? e.message : "ağ hatası"}` };
  }
  if (!res.ok) return { ok: false, error: `Takım araması başarısız: HTTP ${res.status}` };

  const j: any = await res.json();
  const list: any[] = Array.isArray(j?.data) ? j.data : [];
  const norm = (x: unknown) => String(x ?? "").trim().toLowerCase();
  let exact = list.filter(
    (t) => norm(t?.name) === norm(name) && (!tag || norm(t?.tag) === norm(tag))
  );
  if (exact.length === 0 && list.length === 1) exact = list;
  if (exact.length === 0) {
    if (list.length > 1)
      return {
        ok: false,
        error: `Birden fazla takım bulundu: ${list.slice(0, 5).map((t) => `${t?.name}#${t?.tag}`).join(", ")} — tag ile netleştirin.`,
      };
    return { ok: false, error: `"${name}${tag ? `#${tag}` : ""}" adında Premier takımı bulunamadı.` };
  }
  return {
    ok: true,
    teams: exact.map((t) => ({
      id: String(t.id),
      name: String(t.name),
      tag: String(t.tag ?? ""),
    })),
  };
}
