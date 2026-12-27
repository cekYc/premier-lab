// Kaynaktan bağımsız veri modeli.
//
// Her veri kaynağı (elle giriş, HenrikDev) bu modele çevrilir; analiz ve arayüz
// yalnızca bunu tanır. Bilinmeyen alan `undefined` kalır ve hiçbir yerde 0
// sayılmaz: "veri yok" ile "hiç yapamadı" farklı şeylerdir.

export const ROLES = ["duelist", "initiator", "controller", "sentinel", "flex"] as const;
export type Role = (typeof ROLES)[number];
/** Ajanların resmi rolleri; "flex" bir ajan rolü değil, takım içi görevdir. */
export type AgentRole = Exclude<Role, "flex">;

export const MATCH_TYPES = ["premier", "scrim", "tournament", "other"] as const;
export type MatchType = (typeof MATCH_TYPES)[number];

export type Side = "attack" | "defense";
export type BuyType = "pistol" | "eco" | "force" | "full";
export type MatchSource = "manual" | "henrikdev" | "demo";
export type MatchResult = "win" | "loss" | "draw";
export type WinMethod = "elimination" | "detonation" | "defuse" | "time" | "surrender";

export interface Player {
  id: string;
  /** Riot hesabının değişmeyen kimliği. İsim değişse de oyuncu aynı kalır. */
  puuid?: string;
  name: string;
  tag?: string;
  /** Kullanıcı adı elle değiştirdiyse senkron Riot adıyla ezmez. */
  nameEdited?: boolean;
  role: Role;
  /** Rol oynanan ajanlardan tahmin edildiyse true; kullanıcı seçince kalkar. */
  roleGuessed?: boolean;
  agentPool: string[];
}

export interface Team {
  id: string;
  name: string;
  tag?: string;
  region?: string;
  /** 1-22, bkz. domain/game.ts DIVISIONS. */
  division?: number;
  /** "opponent": rakip analizi için izlenen takım. */
  kind: "own" | "opponent";
  /** Oyun içindeki Premier adı ve etiketi; maç geçmişi bununla bulunur. */
  premierName?: string;
  premierTag?: string;
  /** Oyuncu taramasında başka takıma ait çıkan maçlar; tekrar indirilmez. */
  scanCache?: string[];
  /** Kullanıcının sildiği maçlar; senkron bunları geri getirmez. */
  ignoredMatches?: string[];
  /** İndirilemeyen maçların deneme sayısı; sıranın sonuna atılır. */
  failedMatches?: Record<string, number>;
  players: Player[];
}

export interface RoundRecord {
  /** 1'den başlar. */
  number: number;
  /** Uzatmada tarafı takım seçer; plant yoksa bilinemez ve boş kalır. */
  side?: Side;
  won: boolean;
  ourBuy?: BuyType;
  theirBuy?: BuyType;
  /** Spike'ın kurulduğu bölge. Kurulmadıysa boştur. */
  site?: string;
  plantedBy?: "us" | "them";
  winMethod?: WinMethod;
  firstKillByUs?: boolean;
  firstKillPlayerId?: string;
  firstDeathPlayerId?: string;
}

/** Round dökümü olmayan maçlar için elle girilen özet. */
export interface RoundSummary {
  pistolsWon?: number;
  pistolsPlayed?: number;
  attackWon?: number;
  attackPlayed?: number;
  defenseWon?: number;
  defensePlayed?: number;
  ecoWon?: number;
  ecoPlayed?: number;
  forceWon?: number;
  forcePlayed?: number;
  fullWon?: number;
  fullPlayed?: number;
  plantsFor?: number;
  postPlantWon?: number;
  plantsAgainst?: number;
  retakesWon?: number;
  siteHits?: Record<string, number>;
}

export interface PlayerMatchStats {
  playerId: string;
  agent?: string;
  kills: number;
  deaths: number;
  assists: number;
  acs?: number;
  adr?: number;
  /** 0-100 */
  hsPct?: number;
  /** 0-100 */
  kastPct?: number;
  firstKills?: number;
  firstDeaths?: number;
  /** Takım arkadaşının birkaç saniye içinde karşılık verdiği ölümler. */
  tradedDeaths?: number;
  tradeKills?: number;
  /** Takımda tek başına kaldığı (1vX) roundlar. */
  clutchAttempts?: number;
  clutchWins?: number;
  /** Girilen 1vX'lerden ortalama bir oyuncunun kazanacağı sayı. */
  clutchExpected?: number;
  multikills?: { k3: number; k4: number; k5: number };
  creditsSpent?: number;
}

export interface VodNote {
  id: string;
  timeSec?: number;
  roundNo?: number;
  tag: string;
  note: string;
}

export interface Match {
  id: string;
  teamId: string;
  source: MatchSource;
  sourceMatchId?: string;
  /** Maçı üreten çevirici sürümü; eskiyse senkron maçı yeniden hesaplar. */
  importVersion?: number;
  /** ISO 8601. Elle girilen maçlarda saat bilinmez, 12:00Z yazılır. */
  date: string;
  /** Aynı gün oynanan maçların sırası; büyük olan daha geç oynanmıştır. */
  seq?: number;
  /** Örn. "e10a3". */
  season?: string;
  map: string;
  opponent: string;
  opponentTag?: string;
  matchType: MatchType;
  roundsWon: number;
  roundsLost: number;
  result: MatchResult;
  startedSide?: Side;
  rounds?: RoundRecord[];
  roundSummary?: RoundSummary;
  playerStats: PlayerMatchStats[];
  notes?: string;
  vodUrl?: string;
  vodNotes?: VodNote[];
}

export interface Database {
  version: number;
  teams: Team[];
  matches: Match[];
}

export const resultOf = (won: number, lost: number): MatchResult =>
  won > lost ? "win" : won < lost ? "loss" : "draw";

export const hasRounds = (m: Pick<Match, "rounds">): boolean => (m.rounds?.length ?? 0) > 0;
