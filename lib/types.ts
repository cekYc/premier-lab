// ─── Kaynak-agnostik kanonik veri modeli ───────────────────────────────────
// Tüm veri kaynakları (manuel giriş, ileride API adaptörleri) bu modele map
// edilir. UI yalnızca bu modeli tanır; kaynak değişince UI bozulmaz.
// Elde edilemeyen alanlar `undefined` bırakılır — analiz katmanı her metrik için
// "coverage" (kaç maçta veri var) raporlar, 0 uydurma değer üretmez.

export type Role = "duelist" | "initiator" | "controller" | "sentinel" | "flex";
export type Side = "attack" | "defense";
export type BuyType = "pistol" | "eco" | "force" | "full";
export type MatchSource = "manual" | "henrikdev" | "riot" | "other";
export type MatchType = "premier" | "scrim" | "tournament" | "other";
export type WinMethod = "elimination" | "detonation" | "defuse" | "time" | "surrender";

export interface Player {
  id: string;
  name: string;
  tag?: string;          // Riot tag (örn. "TR1")
  role: Role;            // birincil rol
  agentPool: string[];
}

export interface Team {
  id: string;
  name: string;
  tag?: string;
  region?: string;
  division?: number;     // Premier division (varsa)
  kind?: "own" | "opponent"; // opponent = scouting için izlenen rakip (varsayılan: own)
  premierName?: string;  // oyun içi Premier takım adı — senkron kimliği TAKIM BAŞINA
  premierTag?: string;   //   (çoklu takımda her takım kendi geçmişini çeker)
  scanCache?: string[];  // oyuncu-taramasında "bu takıma ait değil" çıkan maç id'leri
  players: Player[];
}

// Round bazlı detay — API adaptörü veya detaylı manuel giriş doldurur.
export interface RoundRecord {
  number: number;              // 1'den başlar
  side: Side;                  // bizim taraf
  won: boolean;
  ourBuy?: BuyType;
  theirBuy?: BuyType;
  site?: string;               // spike site (A/B/C) — attack'ta hedef, defense'te vurulan
  plantedBy?: "us" | "them";   // spike'ı kim dikti
  winMethod?: WinMethod;
  firstKillByUs?: boolean;     // ilk kill bize mi ait
  firstKillPlayerId?: string;  // bizimse: kill atan oyuncumuz
  firstDeathPlayerId?: string; // ilk ölen bizimse: oyuncumuz
}

// Round detayı yoksa (hızlı manuel giriş) maç düzeyi özet — fallback katmanı.
export interface RoundSummary {
  pistolsWon?: number;
  pistolsPlayed?: number;      // normalde 2
  attackWon?: number;
  attackPlayed?: number;
  defenseWon?: number;
  defensePlayed?: number;
  ecoWon?: number;   ecoPlayed?: number;    // bizim eco atlığımız roundlar
  forceWon?: number; forcePlayed?: number;
  fullWon?: number;  fullPlayed?: number;
  plantsFor?: number;      postPlantWon?: number;   // attack: plant sonrası kazanım
  plantsAgainst?: number;  retakesWon?: number;     // defense: retake başarısı
  siteHits?: Record<string, number>;               // attack'ta gidilen site dağılımı
}

export interface Multikills {
  k3: number;
  k4: number;
  k5: number;
}

export interface PlayerMatchStats {
  playerId: string;
  agent?: string;
  role?: Role;               // bu maçta oynanan rol (birincil rolden farklı olabilir)
  kills: number;
  deaths: number;
  assists: number;
  acs?: number;
  adr?: number;
  hsPct?: number;            // 0-100
  kastPct?: number;          // 0-100
  firstKills?: number;
  firstDeaths?: number;
  tradedDeaths?: number;     // ölümlerinin kaçı takımca takas edildi
  tradeKills?: number;       // takım arkadaşının ölümünü takas eden kill sayısı
  clutchAttempts?: number;   // takımda tek kalıp 1vX'e girme
  clutchWins?: number;
  multikills?: Multikills;
  plants?: number;
  defuses?: number;
  utilDamage?: number;       // utility hasarı
  creditsSpent?: number;     // ekonomi verimi için (hasar / 1000 kredi)
}

// VOD inceleme notu: zaman damgası + kategori etiketi + serbest not.
// Bulgu kategorileriyle aynı dili konuşur — "retake bulgusu" çıktıysa
// VOD'daki retake anları buradan bulunur.
export interface VodNote {
  id: string;
  timeSec?: number;   // VOD içi saniye (YouTube linkine t= olarak eklenir)
  roundNo?: number;
  tag: string;        // pistol | entry | trade | post-plant | retake | ...
  note: string;
}

export interface Match {
  id: string;
  teamId: string;
  source: MatchSource;
  sourceMatchId?: string;    // kaynak sistemdeki maç id'si (dedup için)
  date: string;              // ISO
  seq?: number;              // aynı gün içindeki oynanma sırası (büyük = daha geç)
  season?: string;           // Premier sezonu (örn. "e9a3") — sezon bazlı analiz için
  map: string;
  opponent: string;
  opponentTag?: string;      // rakibin Premier tag'i (otomatik scouting için)
  matchType: MatchType;
  roundsWon: number;
  roundsLost: number;
  result: "win" | "loss" | "draw";
  startedSide?: Side;
  rounds?: RoundRecord[];    // tam detay (varsa)
  roundSummary?: RoundSummary; // özet fallback
  playerStats: PlayerMatchStats[];
  notes?: string;
  vodUrl?: string;
  vodNotes?: VodNote[];
}

export interface DB {
  teams: Team[];
  matches: Match[];
}
