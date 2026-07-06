// ─── Metrik motoru ──────────────────────────────────────────────────────────
// Her metrik { value, num, den, matches } döner: value=null → "veri yok".
// Round detayı varsa oradan, yoksa RoundSummary fallback'inden hesaplanır.
// `matches` alanı coverage'dır: kaç maç bu metriğe veri sağladı.

import {
  BuyType,
  Match,
  Player,
  PlayerMatchStats,
  Role,
  RoundSummary,
  Team,
} from "../types";

export interface Stat {
  value: number | null; // num/den (oran) — den 0 ise null
  num: number;
  den: number;
  matches: number; // kaç maçtan veri geldi
}

const stat = (num: number, den: number, matches: number): Stat => ({
  value: den > 0 ? num / den : null,
  num,
  den,
  matches,
});

const EMPTY_STAT: Stat = { value: null, num: 0, den: 0, matches: 0 };

function addTo(target: { num: number; den: number; matches: number }, num: number, den: number) {
  if (den > 0) {
    target.num += num;
    target.den += den;
    target.matches += 1;
  }
}

// ─── Maç başına normalize edilmiş gerçekler ────────────────────────────────
// Round detayı ile özet girişini tek forma indirger.

interface Pair {
  won: number;
  played: number;
}

export interface MatchFacts {
  match: Match;
  pistols?: Pair;
  attack?: Pair;
  defense?: Pair;
  buys: Partial<Record<BuyType, Pair>>;
  postPlant?: Pair; // attack: plant sonrası kazanılan
  retake?: Pair;    // defense: rakip plant sonrası kazanılan
  siteHits?: Record<string, number>; // attack'ta gidilen site
  fkRounds?: Pair;        // ilk kill bizde olan roundlar → kazanma
  fdRounds?: Pair;        // ilk ölüm bizde olan roundlar → kazanma
  afterPistolWin?: Pair;  // kazanılan pistol sonrası 2. round (anti-eco)
}

export function extractFacts(m: Match): MatchFacts {
  const f: MatchFacts = { match: m, buys: {} };

  if (m.rounds && m.rounds.length > 0) {
    const pair = (): Pair => ({ won: 0, played: 0 });
    const bump = (p: Pair, won: boolean) => {
      p.played += 1;
      if (won) p.won += 1;
    };
    f.pistols = pair();
    f.attack = pair();
    f.defense = pair();
    f.postPlant = pair();
    f.retake = pair();
    f.fkRounds = pair();
    f.fdRounds = pair();
    f.afterPistolWin = pair();
    f.siteHits = {};

    const sorted = [...m.rounds].sort((a, b) => a.number - b.number);
    for (const r of sorted) {
      bump(r.side === "attack" ? f.attack : f.defense, r.won);

      const isPistol = r.number === 1 || r.number === 13;
      if (isPistol || r.ourBuy === "pistol") bump(f.pistols, r.won);
      else if (r.ourBuy) {
        f.buys[r.ourBuy] ??= pair();
        bump(f.buys[r.ourBuy]!, r.won);
      }

      if (r.side === "attack" && r.plantedBy === "us") bump(f.postPlant, r.won);
      if (r.side === "defense" && r.plantedBy === "them") bump(f.retake, r.won);

      if (r.side === "attack" && r.site)
        f.siteHits[r.site] = (f.siteHits[r.site] ?? 0) + 1;

      if (r.firstKillByUs === true) bump(f.fkRounds, r.won);
      if (r.firstKillByUs === false) bump(f.fdRounds, r.won);

      if (r.number === 2 || r.number === 14) {
        const prev = sorted.find((x) => x.number === r.number - 1);
        if (prev?.won) bump(f.afterPistolWin, r.won);
      }
    }
    if (Object.keys(f.siteHits).length === 0) f.siteHits = undefined;
    return f;
  }

  // Özet fallback
  const s: RoundSummary = m.roundSummary ?? {};
  const p = (won?: number, played?: number): Pair | undefined =>
    played !== undefined && won !== undefined ? { won, played } : undefined;

  f.pistols = p(s.pistolsWon, s.pistolsPlayed);
  f.attack = p(s.attackWon, s.attackPlayed);
  f.defense = p(s.defenseWon, s.defensePlayed);
  if (s.ecoPlayed) f.buys.eco = { won: s.ecoWon ?? 0, played: s.ecoPlayed };
  if (s.forcePlayed) f.buys.force = { won: s.forceWon ?? 0, played: s.forcePlayed };
  if (s.fullPlayed) f.buys.full = { won: s.fullWon ?? 0, played: s.fullPlayed };
  if (s.plantsFor !== undefined && s.postPlantWon !== undefined)
    f.postPlant = { won: s.postPlantWon, played: s.plantsFor };
  if (s.plantsAgainst !== undefined && s.retakesWon !== undefined)
    f.retake = { won: s.retakesWon, played: s.plantsAgainst };
  f.siteHits = s.siteHits;
  return f;
}

// ─── Takım metrikleri ──────────────────────────────────────────────────────

export interface MapMetrics {
  map: string;
  matches: number;
  wins: number;
  winRate: number;
  attackWR: Stat;
  defenseWR: Stat;
  siteHits: Record<string, number>;
  predictability: number | null; // 0-1: 1 = tamamen tahmin edilebilir (tek site)
  topSite: string | null;
  topSiteShare: number | null;
}

export interface TeamMetrics {
  games: number;
  wins: number;
  losses: number;
  roundWR: Stat;
  attackWR: Stat;
  defenseWR: Stat;
  pistolWR: Stat;
  buyWR: Record<BuyType, Stat>;
  postPlantWR: Stat;
  retakeWR: Stat;
  fkRoundWR: Stat;       // FK aldığımız roundların kazanımı
  fdRoundWR: Stat;       // FD verdiğimiz roundların kazanımı
  fkRate: Stat;          // roundların ne kadarında FK bizde
  afterPistolWR: Stat;   // pistol kazanımı sonrası 2. round
  tradeEfficiency: Stat; // takas edilen ölümler / tüm ölümler
  maps: MapMetrics[];
  formLine: { date: string; label: string; won: boolean; roundDiff: number }[];
}

function normalizedPredictability(hits: Record<string, number>): number | null {
  const vals = Object.values(hits).filter((v) => v > 0);
  const total = vals.reduce((a, b) => a + b, 0);
  if (total < 6 || vals.length === 0) return null; // örneklem çok küçük
  const k = Math.max(Object.keys(hits).length, 2);
  const h = -vals.reduce((acc, v) => {
    const p = v / total;
    return acc + p * Math.log2(p);
  }, 0);
  const hMax = Math.log2(k);
  return hMax > 0 ? 1 - h / hMax : 1;
}

export function computeTeamMetrics(matches: Match[]): TeamMetrics {
  const facts = matches.map(extractFacts);
  const mk = () => ({ num: 0, den: 0, matches: 0 });

  const agg = {
    round: mk(), attack: mk(), defense: mk(), pistol: mk(),
    eco: mk(), force: mk(), full: mk(),
    postPlant: mk(), retake: mk(),
    fkRound: mk(), fdRound: mk(), fkRate: mk(), afterPistol: mk(),
    trade: mk(),
  };

  const mapAgg = new Map<string, {
    matches: number; wins: number; roundsWon: number; roundsPlayed: number;
    attack: { num: number; den: number; matches: number };
    defense: { num: number; den: number; matches: number };
    siteHits: Record<string, number>;
  }>();

  for (const f of facts) {
    const m = f.match;
    addTo(agg.round, m.roundsWon, m.roundsWon + m.roundsLost);
    if (f.attack) addTo(agg.attack, f.attack.won, f.attack.played);
    if (f.defense) addTo(agg.defense, f.defense.won, f.defense.played);
    if (f.pistols) addTo(agg.pistol, f.pistols.won, f.pistols.played);
    if (f.buys.eco) addTo(agg.eco, f.buys.eco.won, f.buys.eco.played);
    if (f.buys.force) addTo(agg.force, f.buys.force.won, f.buys.force.played);
    if (f.buys.full) addTo(agg.full, f.buys.full.won, f.buys.full.played);
    if (f.postPlant) addTo(agg.postPlant, f.postPlant.won, f.postPlant.played);
    if (f.retake) addTo(agg.retake, f.retake.won, f.retake.played);
    if (f.fkRounds) addTo(agg.fkRound, f.fkRounds.won, f.fkRounds.played);
    if (f.fdRounds) addTo(agg.fdRound, f.fdRounds.won, f.fdRounds.played);
    if (f.fkRounds && f.fdRounds) {
      const total = f.fkRounds.played + f.fdRounds.played;
      addTo(agg.fkRate, f.fkRounds.played, total);
    }
    if (f.afterPistolWin) addTo(agg.afterPistol, f.afterPistolWin.won, f.afterPistolWin.played);

    // takım trade verimi: oyuncu istatistiklerinden
    let deaths = 0, traded = 0, has = false;
    for (const ps of m.playerStats) {
      if (ps.tradedDeaths !== undefined) {
        deaths += ps.deaths;
        traded += ps.tradedDeaths;
        has = true;
      }
    }
    if (has) addTo(agg.trade, traded, deaths);

    // harita bazlı
    let ma = mapAgg.get(m.map);
    if (!ma) {
      ma = {
        matches: 0, wins: 0, roundsWon: 0, roundsPlayed: 0,
        attack: mk(), defense: mk(), siteHits: {},
      };
      mapAgg.set(m.map, ma);
    }
    ma.matches += 1;
    if (m.result === "win") ma.wins += 1;
    ma.roundsWon += m.roundsWon;
    ma.roundsPlayed += m.roundsWon + m.roundsLost;
    if (f.attack) addTo(ma.attack, f.attack.won, f.attack.played);
    if (f.defense) addTo(ma.defense, f.defense.won, f.defense.played);
    if (f.siteHits)
      for (const [site, n] of Object.entries(f.siteHits))
        ma.siteHits[site] = (ma.siteHits[site] ?? 0) + n;
  }

  const maps: MapMetrics[] = [...mapAgg.entries()]
    .map(([map, a]) => {
      const pred = normalizedPredictability(a.siteHits);
      const entries = Object.entries(a.siteHits).sort((x, y) => y[1] - x[1]);
      const totalHits = entries.reduce((acc, [, n]) => acc + n, 0);
      return {
        map,
        matches: a.matches,
        wins: a.wins,
        winRate: a.wins / a.matches,
        attackWR: stat(a.attack.num, a.attack.den, a.attack.matches),
        defenseWR: stat(a.defense.num, a.defense.den, a.defense.matches),
        siteHits: a.siteHits,
        predictability: pred,
        topSite: entries[0]?.[0] ?? null,
        topSiteShare: totalHits > 0 ? entries[0][1] / totalHits : null,
      };
    })
    .sort((a, b) => b.matches - a.matches);

  // Kronolojik sıra: gün, gün içi seq (oynanma sırası), tam tarih
  const formLine = [...matches]
    .sort(
      (a, b) =>
        a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) ||
        (a.seq ?? 0) - (b.seq ?? 0) ||
        a.date.localeCompare(b.date)
    )
    .map((m) => ({
      date: m.date,
      label: `${m.map} vs ${m.opponent}`,
      won: m.result === "win",
      roundDiff: m.roundsWon - m.roundsLost,
    }));

  const S = (a: { num: number; den: number; matches: number }) => stat(a.num, a.den, a.matches);

  return {
    games: matches.length,
    wins: matches.filter((m) => m.result === "win").length,
    losses: matches.filter((m) => m.result === "loss").length,
    roundWR: S(agg.round),
    attackWR: S(agg.attack),
    defenseWR: S(agg.defense),
    pistolWR: S(agg.pistol),
    buyWR: { pistol: S(agg.pistol), eco: S(agg.eco), force: S(agg.force), full: S(agg.full) },
    postPlantWR: S(agg.postPlant),
    retakeWR: S(agg.retake),
    fkRoundWR: S(agg.fkRound),
    fdRoundWR: S(agg.fdRound),
    fkRate: S(agg.fkRate),
    afterPistolWR: S(agg.afterPistol),
    tradeEfficiency: S(agg.trade),
    maps,
    formLine,
  };
}

// ─── Oyuncu metrikleri ─────────────────────────────────────────────────────

export interface PlayerMetrics {
  player: Player;
  games: number;
  roundsPlayed: number;
  kd: number | null;
  kills: number;
  deaths: number;
  assists: number;
  acs: Stat;      // value = ortalama ACS (den = maç)
  adr: Stat;
  hsPct: Stat;
  kast: Stat;
  fkPerRound: Stat;
  fdPerRound: Stat;
  fkfd: { fk: number; fd: number; matches: number };
  tradedDeathPct: Stat;
  clutch: { attempts: number; wins: number; matches: number };
  multikillsPerMatch: Stat;
  utilDamagePerRound: Stat;
  econEfficiency: Stat; // 1000 krediye düşen hasar
  // 0-100 alt skorlar: mekanik ↔ oyun bilgisi ayrımı
  mechanics: number | null;
  gameSense: number | null;
  radar: { axis: string; value: number }[] | null;
}

// Ölçek yardımcıları: değeri [lo, hi] aralığından 0-100'e taşır
const scale = (v: number, lo: number, hi: number) =>
  Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));

// Rol beklentileri — zayıflık kuralları ve değerlendirme aynı kefeye koymaz.
export const ROLE_EXPECTATIONS: Record<
  Role,
  { fkPerRoundMin?: number; fdPerRoundMax: number; label: string }
> = {
  duelist:    { fkPerRoundMin: 0.11, fdPerRoundMax: 0.16, label: "Duelist" },
  initiator:  { fdPerRoundMax: 0.12, label: "Initiator" },
  controller: { fdPerRoundMax: 0.11, label: "Controller" },
  sentinel:   { fdPerRoundMax: 0.09, label: "Sentinel" },
  flex:       { fdPerRoundMax: 0.12, label: "Flex" },
};

export function computePlayerMetrics(team: Team, matches: Match[]): PlayerMetrics[] {
  return team.players.map((player) => {
    const rows: { ps: PlayerMatchStats; rounds: number }[] = [];
    for (const m of matches) {
      const ps = m.playerStats.find((p) => p.playerId === player.id);
      if (ps) rows.push({ ps, rounds: m.roundsWon + m.roundsLost });
    }

    const games = rows.length;
    const roundsPlayed = rows.reduce((a, r) => a + r.rounds, 0);
    const kills = rows.reduce((a, r) => a + r.ps.kills, 0);
    const deaths = rows.reduce((a, r) => a + r.ps.deaths, 0);
    const assists = rows.reduce((a, r) => a + r.ps.assists, 0);

    // Round ağırlıklı ortalama (yalnızca verisi olan maçlar)
    const wavg = (get: (ps: PlayerMatchStats) => number | undefined): Stat => {
      let num = 0, den = 0, cnt = 0;
      for (const { ps, rounds } of rows) {
        const v = get(ps);
        if (v !== undefined) {
          num += v * rounds;
          den += rounds;
          cnt += 1;
        }
      }
      return { value: den > 0 ? num / den : null, num, den, matches: cnt };
    };
    // Toplam oranı (num toplamı / den toplamı)
    const tally = (
      getNum: (ps: PlayerMatchStats) => number | undefined,
      getDen: (ps: PlayerMatchStats, rounds: number) => number | undefined
    ): Stat => {
      let num = 0, den = 0, cnt = 0;
      for (const { ps, rounds } of rows) {
        const n = getNum(ps);
        const d = getDen(ps, rounds);
        if (n !== undefined && d !== undefined && d > 0) {
          num += n;
          den += d;
          cnt += 1;
        }
      }
      return { value: den > 0 ? num / den : null, num, den, matches: cnt };
    };

    const acs = wavg((p) => p.acs);
    const adr = wavg((p) => p.adr);
    const hsPct = wavg((p) => p.hsPct);
    const kast = wavg((p) => p.kastPct);
    const fkPerRound = tally((p) => p.firstKills, (_p, r) => r);
    const fdPerRound = tally((p) => p.firstDeaths, (_p, r) => r);
    const tradedDeathPct = tally(
      (p) => p.tradedDeaths,
      (p) => (p.tradedDeaths !== undefined ? p.deaths : undefined)
    );
    const multikillsPerMatch = tally(
      (p) => (p.multikills ? p.multikills.k3 + p.multikills.k4 + p.multikills.k5 : undefined),
      () => 1
    );
    const utilDamagePerRound = tally((p) => p.utilDamage, (_p, r) => r);

    // ekonomi verimi: toplam hasar (adr*round) / (harcanan kredi / 1000)
    let econDmg = 0, econCredits = 0, econCnt = 0;
    for (const { ps, rounds } of rows) {
      if (ps.adr !== undefined && ps.creditsSpent !== undefined && ps.creditsSpent > 0) {
        econDmg += ps.adr * rounds;
        econCredits += ps.creditsSpent;
        econCnt += 1;
      }
    }
    const econEfficiency: Stat = {
      value: econCredits > 0 ? econDmg / (econCredits / 1000) : null,
      num: econDmg,
      den: econCredits / 1000,
      matches: econCnt,
    };

    const clutch = rows.reduce(
      (a, { ps }) => {
        if (ps.clutchAttempts !== undefined) {
          a.attempts += ps.clutchAttempts;
          a.wins += ps.clutchWins ?? 0;
          a.matches += 1;
        }
        return a;
      },
      { attempts: 0, wins: 0, matches: 0 }
    );

    const fkfd = {
      fk: fkPerRound.num,
      fd: fdPerRound.num,
      matches: Math.min(fkPerRound.matches, fdPerRound.matches),
    };

    // ── Mekanik vs oyun bilgisi ayrımı ──
    // Mekanik: crosshair yerleşimi + duello kazanımı → HS%, ADR, multikill üretimi.
    // Bilgi:   pozisyon, timing, takas edilebilir ölüm, hayatta kalma → KAST,
    //          FD'den kaçınma, ölümlerin takas edilebilirliği.
    let mechanics: number | null = null;
    if (hsPct.value !== null || adr.value !== null) {
      const parts: number[] = [];
      if (hsPct.value !== null) parts.push(scale(hsPct.value, 10, 35));
      if (adr.value !== null) parts.push(scale(adr.value, 80, 180));
      if (multikillsPerMatch.value !== null)
        parts.push(scale(multikillsPerMatch.value, 0, 2.5));
      mechanics = parts.reduce((a, b) => a + b, 0) / parts.length;
    }
    let gameSense: number | null = null;
    if (kast.value !== null || fdPerRound.value !== null) {
      const parts: number[] = [];
      if (kast.value !== null) parts.push(scale(kast.value, 55, 82));
      if (fdPerRound.value !== null) parts.push(scale(0.2 - fdPerRound.value, 0, 0.16));
      if (tradedDeathPct.value !== null) parts.push(scale(tradedDeathPct.value * 100, 15, 60));
      gameSense = parts.reduce((a, b) => a + b, 0) / parts.length;
    }

    let radar: PlayerMetrics["radar"] = null;
    if (games > 0 && acs.value !== null) {
      radar = [
        { axis: "Mekanik", value: mechanics ?? 0 },
        { axis: "Oyun Bilgisi", value: gameSense ?? 0 },
        { axis: "Etki (ACS)", value: scale(acs.value, 120, 300) },
        {
          axis: "Entry",
          value: fkPerRound.value !== null ? scale(fkPerRound.value, 0, 0.18) : 0,
        },
        {
          axis: "Clutch",
          value:
            clutch.attempts >= 3 ? scale(clutch.wins / clutch.attempts, 0, 0.5) : 0,
        },
        {
          axis: "Takım Oyunu",
          value:
            tradedDeathPct.value !== null
              ? scale(tradedDeathPct.value * 100, 15, 60)
              : kast.value !== null
                ? scale(kast.value, 55, 82)
                : 0,
        },
      ];
    }

    return {
      player, games, roundsPlayed, kills, deaths, assists,
      kd: deaths > 0 ? kills / deaths : null,
      acs, adr, hsPct, kast, fkPerRound, fdPerRound, fkfd,
      tradedDeathPct, clutch, multikillsPerMatch, utilDamagePerRound,
      econEfficiency, mechanics, gameSense, radar,
    };
  });
}

export const pct = (v: number | null, digits = 0): string =>
  v === null ? "—" : `${(v * 100).toFixed(digits)}%`;

export const num = (v: number | null, digits = 1): string =>
  v === null ? "—" : v.toFixed(digits);
