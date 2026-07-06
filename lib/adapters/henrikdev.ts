/* eslint-disable @typescript-eslint/no-explicit-any */
// ─── HenrikDev v4 maç adaptörü ─────────────────────────────────────────────
// /valorant/v4/match/{region}/{matchid} yanıtını kanonik Match modeline çevirir.
// Unofficial API olduğu için tamamen savunmacı: alan bulunamazsa metrik
// `undefined` kalır, import asla patlamaz. Kill timeline'ından FK/FD, trade,
// KAST, multikill ve clutch türetilir — bunlar kaynakta hazır gelmez.
//
// Taraf tespiti öncelik sırası:
//   1. teams[].premier_roster adı/tag'i (otomatik senkronun kullandığı yol)
//   2. Kadro isim#tag çoğunluğu (en az 3 eşleşme ister)

import { Match, Player, PlayerMatchStats, RoundRecord, Side, WinMethod } from "../types";

const TRADE_WINDOW_MS = 5000;

interface KillEvent {
  round: number; // 0 tabanlı
  timeMs: number;
  killerPuuid: string;
  killerTeam: string;
  victimPuuid: string;
  victimTeam: string;
  assistants: string[];
}

const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();

function numberOr(v: any, fallback?: number): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v?.overall === "number") return v.overall;
  return fallback;
}

function mapWinMethod(result: unknown): WinMethod | undefined {
  const r = norm(result);
  if (!r) return undefined;
  if (r.includes("elim")) return "elimination";
  if (r.includes("defus")) return "defuse";
  if (r.includes("deton") || r.includes("explod") || r.includes("bomb")) return "detonation";
  if (r.includes("surrender")) return "surrender";
  if (r.includes("time") || r.includes("expir")) return "time";
  return undefined;
}

export interface ImportOptions {
  premierName?: string;
  premierTag?: string;
}

export interface ImportResult {
  ok: boolean;
  error?: string;
  match?: Match;
  matchedPlayers?: string[];
  unmatchedRoster?: string[];
}

// Senkron akışı: kadro boşsa ilk maçtan otomatik kurmak için bizim taraftaki
// oyuncuları çıkarır (taraf premier_roster adıyla bulunur).
export function extractOurPlayers(
  raw: any,
  opts: ImportOptions
): { name: string; tag: string; agent?: string }[] | null {
  const data = raw?.data ?? raw;
  const teams: any[] = data?.teams ?? [];
  const players: any[] = data?.players ?? [];
  let side: string | null = null;
  for (const t of teams) {
    const pr = t?.premier_roster ?? t?.roster;
    if (
      pr &&
      norm(pr.name) === norm(opts.premierName) &&
      (!opts.premierTag || norm(pr.tag) === norm(opts.premierTag))
    ) {
      side = String(t?.team_id);
      break;
    }
  }
  if (!side) return null;
  return players
    .filter((p) => String(p?.team_id ?? p?.team ?? "") === side)
    .map((p) => ({
      name: String(p?.name ?? ""),
      tag: String(p?.tag ?? ""),
      agent: p?.agent?.name ? String(p.agent.name) : undefined,
    }))
    .filter((p) => p.name);
}

export function importHenrikMatch(
  raw: any,
  teamId: string,
  roster: Player[],
  opts: ImportOptions = {}
): ImportResult {
  const data = raw?.data ?? raw;
  const players: any[] = data?.players ?? [];
  const teams: any[] = data?.teams ?? [];
  const roundsRaw: any[] = data?.rounds ?? [];
  const killsRaw: any[] = data?.kills ?? [];
  const meta = data?.metadata ?? {};

  if (!Array.isArray(players) || players.length === 0)
    return { ok: false, error: "Yanıtta oyuncu listesi yok — maç verisi eksik veya format değişmiş." };

  // Kadro eşleştirme: isim#tag (tag opsiyonel) → oyuncu id haritası
  const rosterKey = (p: Player) => norm(p.tag ? `${p.name}#${p.tag}` : p.name);
  const gameKey = (gp: any) => norm(`${gp?.name}#${gp?.tag}`);
  const gameKeyNoTag = (gp: any) => norm(gp?.name);

  const byPuuid = new Map<string, { rosterId?: string; teamSide: string; gp: any }>();
  const matched: string[] = [];
  for (const gp of players) {
    let rosterId: string | undefined;
    for (const rp of roster) {
      const rk = rosterKey(rp);
      if (rk === gameKey(gp) || (!rp.tag && rk === gameKeyNoTag(gp))) {
        rosterId = rp.id;
        matched.push(rp.name);
        break;
      }
    }
    byPuuid.set(String(gp?.puuid ?? gameKey(gp)), {
      rosterId,
      teamSide: String(gp?.team_id ?? gp?.team ?? ""),
      gp,
    });
  }

  // ── Bizim taraf ──
  // 1) premier_roster adı/tag'i ile
  let ourSide: string | null = null;
  if (opts.premierName) {
    for (const t of teams) {
      const pr = t?.premier_roster ?? t?.roster;
      if (
        pr &&
        norm(pr.name) === norm(opts.premierName) &&
        (!opts.premierTag || norm(pr.tag) === norm(opts.premierTag))
      ) {
        ourSide = String(t?.team_id);
        break;
      }
    }
  }
  // 2) kadro çoğunluğu fallback'i
  if (!ourSide) {
    const sideVotes = new Map<string, number>();
    for (const { rosterId, teamSide } of byPuuid.values())
      if (rosterId) sideVotes.set(teamSide, (sideVotes.get(teamSide) ?? 0) + 1);
    const top = [...sideVotes.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!top || top[1] < 3)
      return {
        ok: false,
        error: `Takım tarafı belirlenemedi: Premier takım adı eşleşmedi ve kadrodan yalnızca ${top?.[1] ?? 0} oyuncu bulundu (en az 3 gerekli). Takım sayfasındaki senkron ayarlarını ve kadro isim#tag'lerini kontrol edin.`,
        matchedPlayers: matched,
      };
    ourSide = top[0];
  }

  const ourTeam = teams.find((t) => String(t?.team_id) === ourSide);
  const theirTeam = teams.find((t) => String(t?.team_id) !== ourSide);
  const roundsWon = numberOr(ourTeam?.rounds?.won) ?? 0;
  const roundsLost = numberOr(ourTeam?.rounds?.lost) ?? 0;
  const totalRounds = roundsRaw.length || roundsWon + roundsLost;

  // ── Kill eventleri normalize et ──
  const kills: KillEvent[] = killsRaw
    .map((k) => ({
      round: numberOr(k?.round) ?? -1,
      timeMs: numberOr(k?.time_in_round_in_ms) ?? numberOr(k?.round_time_in_ms) ?? 0,
      killerPuuid: String(k?.killer?.puuid ?? ""),
      killerTeam: String(k?.killer?.team ?? k?.killer?.team_id ?? ""),
      victimPuuid: String(k?.victim?.puuid ?? ""),
      victimTeam: String(k?.victim?.team ?? k?.victim?.team_id ?? ""),
      assistants: (k?.assistants ?? []).map((a: any) => String(a?.puuid ?? "")),
    }))
    .filter((k) => k.round >= 0)
    .sort((a, b) => a.round - b.round || a.timeMs - b.timeMs);

  const killsByRound = new Map<number, KillEvent[]>();
  for (const k of kills) {
    if (!killsByRound.has(k.round)) killsByRound.set(k.round, []);
    killsByRound.get(k.round)!.push(k);
  }

  // ── Taraf tespiti: plant eventlerinden ilk yarı saldıranını bul ──
  // (Half 1: round 0-11, Half 2: 12-23, OT: 24+ her round taraf değişir)
  let firstHalfAttacker: string | null = null;
  for (const [i, r] of roundsRaw.entries()) {
    const plantTeam = r?.plant?.player?.team ?? r?.plant?.player?.team_id;
    if (!plantTeam) continue;
    if (i < 12) {
      firstHalfAttacker = String(plantTeam);
      break;
    }
    if (i < 24) {
      // 2. yarıda plant atan takımın tersi, ilk yarının saldıranıdır
      firstHalfAttacker =
        String(plantTeam) === ourSide ? String(theirTeam?.team_id ?? "Red") : ourSide;
      break;
    }
  }
  if (!firstHalfAttacker) firstHalfAttacker = "Red"; // yaygın konvansiyon fallback'i

  const attackerOfRound = (idx: number): string => {
    const other = firstHalfAttacker === ourSide ? String(theirTeam?.team_id ?? "Red") : ourSide!;
    if (idx < 12) return firstHalfAttacker!;
    if (idx < 24) return other;
    return (idx - 24) % 2 === 0 ? firstHalfAttacker! : other;
  };

  // ── Round kayıtları ──
  const roundRecords: RoundRecord[] = roundsRaw.map((r, i) => {
    const ourRoundSide: Side = attackerOfRound(i) === ourSide ? "attack" : "defense";
    const won = String(r?.winning_team ?? r?.winning_team_id) === ourSide;

    // Buy sınıflandırması: takımın ortalama loadout değerinden
    const classify = (side: string): RoundRecord["ourBuy"] => {
      if (i === 0 || i === 12) return "pistol";
      const stats: any[] = r?.stats ?? [];
      let total = 0, n = 0;
      for (const s of stats) {
        const puuid = String(s?.player?.puuid ?? "");
        const info = byPuuid.get(puuid);
        if (info?.teamSide === side) {
          const lv = numberOr(s?.economy?.loadout_value);
          if (lv !== undefined) {
            total += lv;
            n += 1;
          }
        }
      }
      if (n === 0) return undefined;
      const avg = total / n;
      if (avg < 1800) return "eco";
      if (avg < 3800) return "force";
      return "full";
    };

    const plantTeam = r?.plant?.player?.team ?? r?.plant?.player?.team_id;
    const rk = killsByRound.get(i) ?? [];
    const first = rk[0];

    let firstKillByUs: boolean | undefined;
    let firstKillPlayerId: string | undefined;
    let firstDeathPlayerId: string | undefined;
    if (first) {
      firstKillByUs = first.killerTeam === ourSide;
      if (firstKillByUs) firstKillPlayerId = byPuuid.get(first.killerPuuid)?.rosterId;
      else firstDeathPlayerId = byPuuid.get(first.victimPuuid)?.rosterId;
    }

    return {
      number: i + 1,
      side: ourRoundSide,
      won,
      ourBuy: classify(ourSide!),
      theirBuy: classify(String(theirTeam?.team_id ?? "")),
      site: r?.plant?.site ? String(r.plant.site) : undefined,
      plantedBy: plantTeam ? (String(plantTeam) === ourSide ? "us" : "them") : undefined,
      winMethod: mapWinMethod(r?.result ?? r?.end_type),
      firstKillByUs,
      firstKillPlayerId,
      firstDeathPlayerId,
    };
  });

  // ── Oyuncu istatistikleri + timeline türevleri ──
  const derived = new Map<
    string,
    {
      fk: number; fd: number; tradedDeaths: number; tradeKills: number;
      kastRounds: number; k3: number; k4: number; k5: number;
      clutchAttempts: number; clutchWins: number;
    }
  >();
  for (const puuid of byPuuid.keys())
    derived.set(puuid, {
      fk: 0, fd: 0, tradedDeaths: 0, tradeKills: 0, kastRounds: 0,
      k3: 0, k4: 0, k5: 0, clutchAttempts: 0, clutchWins: 0,
    });

  const teamOf = (puuid: string) => byPuuid.get(puuid)?.teamSide ?? "";
  const puuidsBySide = new Map<string, string[]>();
  for (const [puuid, info] of byPuuid)
    puuidsBySide.set(info.teamSide, [...(puuidsBySide.get(info.teamSide) ?? []), puuid]);

  for (let i = 0; i < totalRounds; i++) {
    const rk = killsByRound.get(i) ?? [];
    if (rk.length === 0) continue;

    // FK / FD
    const first = rk[0];
    if (derived.has(first.killerPuuid)) derived.get(first.killerPuuid)!.fk += 1;
    if (derived.has(first.victimPuuid)) derived.get(first.victimPuuid)!.fd += 1;

    // Trade: V öldü → V'nin katili, V'nin takımınca TRADE_WINDOW içinde öldürüldü mü
    for (const death of rk) {
      const avenge = rk.find(
        (k) =>
          k.timeMs > death.timeMs &&
          k.timeMs - death.timeMs <= TRADE_WINDOW_MS &&
          k.victimPuuid === death.killerPuuid &&
          k.killerTeam === death.victimTeam
      );
      if (avenge) {
        if (derived.has(death.victimPuuid)) derived.get(death.victimPuuid)!.tradedDeaths += 1;
        if (derived.has(avenge.killerPuuid)) derived.get(avenge.killerPuuid)!.tradeKills += 1;
      }
    }

    // KAST + multikill
    const killsInRound = new Map<string, number>();
    const deadThisRound = new Set<string>();
    const assistsThisRound = new Set<string>();
    for (const k of rk) {
      killsInRound.set(k.killerPuuid, (killsInRound.get(k.killerPuuid) ?? 0) + 1);
      deadThisRound.add(k.victimPuuid);
      for (const a of k.assistants) assistsThisRound.add(a);
    }
    for (const [puuid, d] of derived) {
      const gotKill = (killsInRound.get(puuid) ?? 0) > 0;
      const gotAssist = assistsThisRound.has(puuid);
      const survived = !deadThisRound.has(puuid);
      let traded = false;
      if (!survived) {
        const myDeath = rk.find((k) => k.victimPuuid === puuid);
        traded = !!(
          myDeath &&
          rk.some(
            (k) =>
              k.timeMs > myDeath.timeMs &&
              k.timeMs - myDeath.timeMs <= TRADE_WINDOW_MS &&
              k.victimPuuid === myDeath.killerPuuid &&
              k.killerTeam === myDeath.victimTeam
          )
        );
      }
      if (gotKill || gotAssist || survived || traded) d.kastRounds += 1;

      const kc = killsInRound.get(puuid) ?? 0;
      if (kc === 3) d.k3 += 1;
      else if (kc === 4) d.k4 += 1;
      else if (kc >= 5) d.k5 += 1;
    }

    // Clutch: takım arkadaşlarının hepsi öldüğünde hayatta kalan tek oyuncu
    const roundWinner = String(roundsRaw[i]?.winning_team ?? roundsRaw[i]?.winning_team_id);
    for (const [side, puuids] of puuidsBySide) {
      if (puuids.length < 2) continue;
      const deadTeammates = [...deadThisRound].filter((p) => teamOf(p) === side);
      if (deadTeammates.length === puuids.length - 1) {
        const lastAlive = puuids.find((p) => !deadThisRound.has(p));
        if (!lastAlive) continue;
        const mateDeaths = rk
          .filter((k) => k.victimTeam === side && k.victimPuuid !== lastAlive)
          .map((k) => k.timeMs);
        if (mateDeaths.length === 0) continue;
        const lastMateDeath = Math.max(...mateDeaths);
        const enemySide = [...puuidsBySide.keys()].find((s) => s !== side);
        const enemies = puuidsBySide.get(enemySide ?? "") ?? [];
        const enemiesDeadByThen = rk.filter(
          (k) => k.victimTeam !== side && k.timeMs <= lastMateDeath
        ).length;
        const enemiesAlive = enemies.length - enemiesDeadByThen;
        if (enemiesAlive >= 1) {
          const d = derived.get(lastAlive)!;
          d.clutchAttempts += 1;
          if (roundWinner === side) d.clutchWins += 1;
        }
      }
    }
  }

  const hasTimeline = kills.length > 0;

  const allStats: PlayerMatchStats[] = players.map((gp) => {
    const puuid = String(gp?.puuid ?? gameKey(gp));
    const info = byPuuid.get(puuid)!;
    const d = derived.get(puuid);
    const stats = gp?.stats ?? {};
    const hs = numberOr(stats?.headshots) ?? 0;
    const bs = numberOr(stats?.bodyshots) ?? 0;
    const ls = numberOr(stats?.legshots) ?? 0;
    const shots = hs + bs + ls;
    const rounds = totalRounds || 1;
    const dmg = numberOr(stats?.damage?.dealt) ?? numberOr(stats?.damage) ?? undefined;
    const score = numberOr(stats?.score);
    const roleGuess = roster.find((r) => r.id === info.rosterId)?.role;

    return {
      playerId: info.rosterId ?? `guest:${gp?.name}#${gp?.tag}`,
      agent: gp?.agent?.name ? String(gp.agent.name) : undefined,
      role: roleGuess,
      kills: numberOr(stats?.kills) ?? 0,
      deaths: numberOr(stats?.deaths) ?? 0,
      assists: numberOr(stats?.assists) ?? 0,
      acs: score !== undefined ? Math.round(score / rounds) : undefined,
      adr: dmg !== undefined ? Math.round((dmg / rounds) * 10) / 10 : undefined,
      hsPct: shots > 0 ? Math.round((hs / shots) * 1000) / 10 : undefined,
      kastPct:
        hasTimeline && d ? Math.round((d.kastRounds / rounds) * 1000) / 10 : undefined,
      firstKills: hasTimeline ? d?.fk : undefined,
      firstDeaths: hasTimeline ? d?.fd : undefined,
      tradedDeaths: hasTimeline ? d?.tradedDeaths : undefined,
      tradeKills: hasTimeline ? d?.tradeKills : undefined,
      clutchAttempts: hasTimeline ? d?.clutchAttempts : undefined,
      clutchWins: hasTimeline ? d?.clutchWins : undefined,
      multikills: hasTimeline && d ? { k3: d.k3, k4: d.k4, k5: d.k5 } : undefined,
      creditsSpent: numberOr(gp?.economy?.spent) ?? undefined,
    };
  });

  // Yalnızca bizim takımın oyuncuları saklanır
  const ourStats = allStats.filter((_, idx) => {
    const gp = players[idx];
    return String(gp?.team_id ?? gp?.team ?? "") === ourSide;
  });

  const startedAt = meta?.started_at ?? meta?.game_start_patched ?? new Date().toISOString();
  const queueId = norm(meta?.queue?.id ?? meta?.queue?.name ?? meta?.mode);
  const season = meta?.season?.short ?? meta?.season?.id ?? undefined;

  const match: Match = {
    id: `hd-${meta?.match_id ?? Date.now()}`,
    teamId,
    source: "henrikdev",
    sourceMatchId: meta?.match_id ? String(meta.match_id) : undefined,
    date: new Date(startedAt).toISOString(),
    season: season ? String(season) : undefined,
    map: String(meta?.map?.name ?? meta?.map ?? "Bilinmiyor"),
    opponent: String(
      theirTeam?.premier_roster?.name ?? theirTeam?.roster?.name ?? "Rakip"
    ),
    opponentTag: theirTeam?.premier_roster?.tag
      ? String(theirTeam.premier_roster.tag)
      : undefined,
    matchType: queueId.includes("premier") ? "premier" : "other",
    roundsWon,
    roundsLost,
    result: roundsWon > roundsLost ? "win" : roundsWon < roundsLost ? "loss" : "draw",
    startedSide: attackerOfRound(0) === ourSide ? "attack" : "defense",
    rounds: roundRecords.length > 0 ? roundRecords : undefined,
    playerStats: ourStats,
  };

  return {
    ok: true,
    match,
    matchedPlayers: matched,
    unmatchedRoster: roster.filter((r) => !matched.includes(r.name)).map((r) => r.name),
  };
}
