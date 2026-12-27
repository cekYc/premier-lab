// Depo ve API testleri için küçük kayıt üreticileri. Bütün adlar uydurmadır.
import type { Match, Player, PlayerMatchStats, Team } from "@/lib/domain/types";

/** Yerel saatle verilen an; test hangi saat diliminde çalışırsa çalışsın gün değişmez. */
export const localIso = (day: string, clock: string): string =>
  new Date(`${day}T${clock}:00`).toISOString();

/** Elle girilen maçın damgası: saat bilinmez, 12:00Z yazılır. */
export const manualIso = (day: string): string => `${day}T12:00:00.000Z`;

export const buildPlayer = (over: Partial<Player> = {}): Player => ({
  id: "pl-1",
  name: "Doruk",
  role: "duelist",
  agentPool: [],
  ...over,
});

export const buildTeam = (over: Partial<Team> = {}): Team => ({
  id: "team-1",
  name: "Kuzey Ekibi",
  kind: "own",
  players: [],
  ...over,
});

export const buildStats = (over: Partial<PlayerMatchStats> = {}): PlayerMatchStats => ({
  playerId: "pl-1",
  kills: 15,
  deaths: 14,
  assists: 4,
  ...over,
});

/** Elle girilmiş, 13-7 kazanılmış maç. */
export const buildMatch = (over: Partial<Match> = {}): Match => ({
  id: "m-1",
  teamId: "team-1",
  source: "manual",
  date: manualIso("2026-03-14"),
  map: "Ascent",
  opponent: "Güney Ekibi",
  matchType: "premier",
  roundsWon: 13,
  roundsLost: 7,
  result: "win",
  playerStats: [],
  ...over,
});

/** HenrikDev'den indirilmiş maç; `sourceId` kaynak kimliğidir. */
export const buildDownloaded = (sourceId: string, over: Partial<Match> = {}): Match =>
  buildMatch({
    id: `hd-${over.teamId ?? "team-1"}-${sourceId}`,
    source: "henrikdev",
    sourceMatchId: sourceId,
    importVersion: 2,
    date: localIso("2026-03-14", "18:00"),
    ...over,
  });
