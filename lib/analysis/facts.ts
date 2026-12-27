// Bir maçı ortak biçime indirger: round dökümü varsa ondan, yoksa elle girilen
// özetten. Bilinmeyen alan boş kalır.
import { hasRounds, type BuyType, type Match, type RoundRecord } from "../domain/types";

export interface Tally {
  won: number;
  played: number;
}

export interface MatchFacts {
  match: Match;
  rounds: Tally;
  pistol?: Tally;
  attack?: Tally;
  defense?: Tally;
  /** Bizim alımımıza göre, rakibinkinden bağımsız. */
  buys: Partial<Record<Exclude<BuyType, "pistol">, Tally>>;
  /** İki takımın da full buy yaptığı roundlar: eşit ekonomi. */
  evenBuy?: Tally;
  /** Biz silahlı, rakip eco: kazanılması beklenen roundlar. */
  antiEco?: Tally;
  /** Saldırıda plant'ten sonra. */
  postPlant?: Tally;
  /** Savunmada rakip plant'inden sonra. */
  retake?: Tally;
  /** İlk kill'i aldığımız / verdiğimiz roundlar. */
  openingWon?: Tally;
  openingLost?: Tally;
  /** Kazanılan pistolün hemen ardındaki round. */
  afterPistolWin?: Tally;
  /** Saldırıda spike'ın kurulduğu bölgeler. */
  sites: Record<string, number>;
}

const tally = (rounds: readonly RoundRecord[]): Tally => ({
  won: rounds.filter((r) => r.won).length,
  played: rounds.length,
});

/** Oynanmamış (teslim olunan) roundlar skora yazılır ama performans verisi değildir. */
export const playedRounds = (m: Match): RoundRecord[] =>
  (m.rounds ?? []).filter((r) => r.winMethod !== "surrender");

/** Pistol roundları: iki yarının ilk roundu. */
export const isPistol = (r: Pick<RoundRecord, "number">): boolean =>
  r.number === 1 || r.number === 13;

export function extractFacts(match: Match): MatchFacts {
  return hasRounds(match) ? factsFromRounds(match) : factsFromSummary(match);
}

function factsFromRounds(match: Match): MatchFacts {
  const rounds = playedRounds(match).sort((a, b) => a.number - b.number);
  const attack = rounds.filter((r) => r.side === "attack");
  const defense = rounds.filter((r) => r.side === "defense");
  const gun = rounds.filter((r) => !isPistol(r));
  const buy = (b: BuyType) => tally(gun.filter((r) => r.ourBuy === b));

  const afterPistolWin = rounds.filter(
    (r) =>
      (r.number === 2 || r.number === 14) &&
      rounds.find((prev) => prev.number === r.number - 1)?.won
  );

  const sites: Record<string, number> = {};
  for (const r of attack)
    if (r.site && r.plantedBy === "us") sites[r.site] = (sites[r.site] ?? 0) + 1;

  return {
    match,
    rounds: tally(rounds),
    pistol: tally(rounds.filter(isPistol)),
    attack: tally(attack),
    defense: tally(defense),
    buys: { eco: buy("eco"), force: buy("force"), full: buy("full") },
    evenBuy: tally(gun.filter((r) => r.ourBuy === "full" && r.theirBuy === "full")),
    antiEco: tally(
      gun.filter((r) => (r.ourBuy === "full" || r.ourBuy === "force") && r.theirBuy === "eco")
    ),
    postPlant: tally(attack.filter((r) => r.plantedBy === "us")),
    retake: tally(defense.filter((r) => r.plantedBy === "them")),
    openingWon: tally(rounds.filter((r) => r.firstKillByUs === true)),
    openingLost: tally(rounds.filter((r) => r.firstKillByUs === false)),
    afterPistolWin: tally(afterPistolWin),
    sites,
  };
}

function factsFromSummary(match: Match): MatchFacts {
  const s = match.roundSummary ?? {};
  // İki sayıdan biri eksikse oran hesaplanamaz; eksik olan 0 kabul edilmez.
  const pair = (won?: number, played?: number): Tally | undefined =>
    won !== undefined && played !== undefined && won <= played ? { won, played } : undefined;
  return {
    match,
    rounds: { won: match.roundsWon, played: match.roundsWon + match.roundsLost },
    pistol: pair(s.pistolsWon, s.pistolsPlayed),
    attack: pair(s.attackWon, s.attackPlayed),
    defense: pair(s.defenseWon, s.defensePlayed),
    buys: {
      eco: pair(s.ecoWon, s.ecoPlayed),
      force: pair(s.forceWon, s.forcePlayed),
      full: pair(s.fullWon, s.fullPlayed),
    },
    postPlant: pair(s.postPlantWon, s.plantsFor),
    retake: pair(s.retakesWon, s.plantsAgainst),
    sites: { ...s.siteHits },
  };
}
