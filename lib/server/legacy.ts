// Sürüm 1 dosyalarını okunabilir hâle getirir.
//
// Eski formlar sayıları denetlemiyordu: HS sütununa yazılmış 145 ya da yarım bir
// kill sayısı dosyada durabilir. Bunlar yüzünden bütün dosyayı reddetmek yerine
// yalnızca o alan düzeltilir: isteğe bağlıysa silinir, zorunluysa yuvarlanır.

type Dict = Record<string, unknown>;

const isDict = (v: unknown): v is Dict => v !== null && typeof v === "object" && !Array.isArray(v);
const dicts = (v: unknown): Dict[] => (Array.isArray(v) ? v.filter(isDict) : []);

const cut = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);

const inRange = (v: unknown, min: number, max: number, integer = false) =>
  typeof v === "number" && v >= min && v <= max && (!integer || Number.isInteger(v)) ? v : undefined;

const count = (v: unknown) => inRange(v, 0, 10_000, true);

/** Sayı olmayan zorunlu alan düzeltilemez; olduğu gibi bırakılır ve dosya reddedilir. */
const requiredCount = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(10_000, Math.max(0, Math.round(v))) : v;

const mapValues = (o: unknown, change: (v: unknown) => unknown): Dict =>
  Object.fromEntries(Object.entries(isDict(o) ? o : {}).map(([k, v]) => [k, change(v)]));

export function cleanV1(raw: unknown): unknown {
  if (!isDict(raw) || raw.version !== undefined) return raw;
  if (!Array.isArray(raw.teams) || !Array.isArray(raw.matches)) return raw;
  return { ...raw, teams: dicts(raw.teams).map(cleanTeam), matches: dicts(raw.matches).map(cleanMatch) };
}

const cleanTeam = (t: Dict): Dict => ({
  ...t,
  name: cut(t.name, 100) || "Adsız takım",
  tag: cut(t.tag, 20),
  premierName: cut(t.premierName, 100),
  premierTag: cut(t.premierTag, 20),
  players: dicts(t.players).map((p) => ({
    ...p,
    name: cut(p.name, 100) || "Adsız oyuncu",
    tag: cut(p.tag, 20),
  })),
});

const cleanMatch = (m: Dict): Dict => ({
  ...m,
  map: cut(m.map, 60) || "Bilinmeyen harita",
  opponent: cut(m.opponent, 100) || "Bilinmeyen rakip",
  opponentTag: cut(m.opponentTag, 20),
  season: cut(m.season, 40),
  notes: cut(m.notes, 5000),
  vodUrl: cleanUrl(m.vodUrl),
  seq: count(m.seq),
  roundsWon: requiredCount(m.roundsWon),
  roundsLost: requiredCount(m.roundsLost),
  roundSummary: m.roundSummary && {
    ...mapValues(m.roundSummary, count),
    siteHits: isDict(m.roundSummary) && mapSites(m.roundSummary.siteHits),
  },
  playerStats: dicts(m.playerStats).map(cleanStats),
  vodNotes: m.vodNotes && dicts(m.vodNotes).map((n) => ({
    ...n,
    timeSec: inRange(n.timeSec, 0, 360_000),
    roundNo: inRange(n.roundNo, 1, 200, true),
    tag: cut(n.tag, 40) || "diğer",
    note: cut(n.note, 2000) ?? "",
  })),
});

/** Bölge sayıları eski sürümde metin olarak da saklanabiliyordu. */
const mapSites = (v: unknown): Dict | undefined => {
  const entries = Object.entries(isDict(v) ? v : {})
    .map(([site, n]) => [site.slice(0, 5), count(Number(n))] as const)
    .filter(([, n]) => n);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

const cleanStats = (s: Dict): Dict => ({
  ...s,
  agent: cut(s.agent, 40) || undefined,
  kills: requiredCount(s.kills),
  deaths: requiredCount(s.deaths),
  assists: requiredCount(s.assists),
  acs: inRange(s.acs, 0, 10_000),
  adr: inRange(s.adr, 0, 10_000),
  hsPct: inRange(s.hsPct, 0, 100),
  kastPct: inRange(s.kastPct, 0, 100),
  firstKills: count(s.firstKills),
  firstDeaths: count(s.firstDeaths),
  tradedDeaths: count(s.tradedDeaths),
  tradeKills: count(s.tradeKills),
  clutchAttempts: count(s.clutchAttempts),
  clutchWins: count(s.clutchWins),
  multikills: s.multikills && mapValues(s.multikills, requiredCount),
  creditsSpent: inRange(s.creditsSpent, 0, 10_000_000),
});

/** Eski alan düz metindi: "youtu.be/abc" de geçerli bir bağlantıydı. */
function cleanUrl(v: unknown): string | undefined {
  const text = cut(v, 1990);
  if (!text) return undefined;
  return /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
}
