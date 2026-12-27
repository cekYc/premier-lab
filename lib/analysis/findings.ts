// Kendi takımınızın teşhisi: hangi zayıflık, ne kadar kesin, ne yapmalı.
import { ROLE_LABEL, SIDE_LABEL } from "../domain/labels";
import type { Side } from "../domain/types";
import {
  PLAYER_TYPICAL,
  PREDICTABLE_SHARE_RATIO,
  ROLE_TYPICAL,
  TEAM_BENCHMARKS,
} from "./benchmarks";
import { confirmed, type Certainty, type Check } from "./certainty";
import { pct, points } from "./format";
import type { PlayerMetrics } from "./player-metrics";
import {
  DEATH_SWING,
  minGap,
  PRIOR_ROUNDS,
  weakChecks,
  type DiagnosedKey,
  type Signal,
} from "./signals";
import { evidence, probAbove, probBelow, probGap, rate, shrink, type Rate } from "./stats";
import type { MapMetrics, TeamMetrics } from "./team-metrics";

export interface Finding {
  id: string;
  /** Konu etiketi: "Pistol", "Bind", oyuncu adı... */
  topic: string;
  playerId?: string;
  title: string;
  /** Öne çıkan sayı ve neyle karşılaştırıldığı. */
  value: string;
  target: string;
  sample: string;
  /** Bu sayı neden önemli. */
  why: string;
  steps: readonly string[];
  certainty: Certainty;
  /** Düzelirse maç başına kazandıracağı tahmini round; hesaplanamıyorsa null. */
  roundsPerMatch: number | null;
  /** Bu bulguyu VOD'da ararken kullanılacak etiket. */
  vodTag?: string;
  score: number;
}

type Advice = Pick<Finding, "title" | "why" | "steps" | "vodTag">;

const TEAM_ADVICE: Record<DiagnosedKey, Advice> = {
  attack: {
    title: "Saldırı tarafında round bulamıyorsunuz",
    why: "Saldırıda takım planla kazanır. Düşük oran genelde geç başlayan ya da utility'siz girilen hücumlardan gelir.",
    steps: [
      "Her harita için bir yavaş, bir hızlı hücum belirleyin; round başında hangisi oynanacak söylensin.",
      "Kaybedilen 5 saldırı roundunu izleyin: 40 saniye kala spike neredeydi?",
      "Elinizde en az iki flash ya da smoke yoksa hücuma girmeyin.",
    ],
    vodTag: "kurulum",
  },
  defense: {
    title: "Savunma tarafında round tutamıyorsunuz",
    why: "Savunma rakibi yavaşlatıp bilgi almaya dayanır. Düşük oran, rakibin siteye rahat girdiğini gösterir.",
    steps: [
      "İlk 15 saniyede bilgi veren bir yetenek kullanın (recon, trip, kamera).",
      "Her site için iki farklı duruş hazırlayın ve roundlar arasında değiştirin.",
      "İlk temasta geri çekilme noktasını önceden konuşun.",
    ],
    vodTag: "kurulum",
  },
  pistol: {
    title: "Pistol roundlarını kaybediyorsunuz",
    why: "Pistol tek round değildir: kaybeden taraf çoğu zaman ardından gelen roundu da silahsız oynar.",
    steps: [
      "Her taraf için tek bir pistol planı ezberleyin, maçta karar vermeyin.",
      "Antrenmanın 20 dakikasını yalnızca pistol tekrarına ayırın.",
      "Kimin zırh, kimin yetenek alacağını önceden belirleyin.",
    ],
    vodTag: "pistol",
  },
  afterPistol: {
    title: "Pistolü kazanıp ardından gelen roundu veriyorsunuz",
    why: "Silahsız rakibe kaybedilen round, pistolün kazandırdığı ekonomiyi siler.",
    steps: [
      "Uzak mesafeden oynayın; yakın köşe ve dar koridorlara tek başına girmeyin.",
      "İkişerli gezin, düşen silahı rakibe bırakmayın.",
      "Bir flash ve bir molly'yi rakibin toplu hücumuna saklayın.",
    ],
    vodTag: "ekonomi",
  },
  full: {
    title: "Full buy roundlarınız düşük kalıyor",
    why: "Silah avantajı sizdeyken ya da eşitken kaybedilen roundlar genelde plan eksikliğinden gelir.",
    steps: [
      "Kaybedilen 5 full buy roundunu izleyip nerede koptuğunu yazın.",
      "En çok tekrar eden aşama için tek bir düzeltme seçin.",
      "Bir hafta yalnızca onu çalışın, sonra yeniden bakın.",
    ],
    vodTag: "kurulum",
  },
  evenBuy: {
    title: "Eşit ekonomide geride kalıyorsunuz",
    why: "İki takım da tam silahlıyken fark, oyun planından doğar. Bu yüzden en dürüst göstergedir.",
    steps: [
      "Kaybedilen 5 full buy roundunu izleyip nerede koptuğunu yazın: harita kontrolü mü, giriş mi, plant sonrası mı?",
      "En çok tekrar eden aşama için tek bir düzeltme seçin.",
      "Bir hafta yalnızca onu çalışın, sonra yeniden bakın.",
    ],
    vodTag: "kurulum",
  },
  antiEco: {
    title: "Silahsız rakibe round veriyorsunuz",
    why: "Bu roundların büyük kısmı kazanılmalı. Verilen her biri rakibe hem round hem silah kazandırır.",
    steps: [
      "Acele etmeyin; rakip yakın mesafe ister, siz uzaktan oynayın.",
      "Her köşeyi iki kişi temizleyin.",
      "Rakibin ekonomisini round başında sesli söyleyin.",
    ],
    vodTag: "ekonomi",
  },
  force: {
    title: "Force roundlarınız para yakıyor",
    why: "Kazanılmayan force, bir sonraki full buy'ı da erteler.",
    steps: [
      "Force kararını tek kişi versin.",
      "Yalnızca yarı sonu ya da rakip ekonomisi kırılacaksa zorlayın.",
      "Yarısı silahlı, yarısı silahsız çıkmayın: ya hep birlikte alın ya hep birlikte biriktirin.",
    ],
    vodTag: "ekonomi",
  },
  postPlant: {
    title: "Spike'ı kurup roundu geri veriyorsunuz",
    why: "Spike kurulunca süre sizin lehinize işler. Buradaki kayıp genelde siteden erken çıkıp tek tek ölmektir.",
    steps: [
      "Her site için iki plant sonrası yerleşim ezberleyin: kim nereye çekilir, kim kimi görür.",
      "Spike'ı, çekileceğiniz yerden görülen noktaya kurun.",
      "Rakibin gelmesini bekleyin; kill aramaya çıkmayın.",
    ],
    vodTag: "plant sonrası",
  },
  retake: {
    title: "Retake'leriniz tutmuyor",
    why: "Retake doğası gereği zordur, ama tek tek girildiğinde neredeyse hiç kazanılmaz.",
    steps: [
      "Girmeden önce toplanın; en az iki yönden aynı anda girin.",
      "Retake için bir smoke ve bir flash saklayın.",
      "Hedef kill değil spike: biri çözmeye başlarken diğerleri onu korusun.",
    ],
    vodTag: "retake",
  },
  openingRate: {
    title: "Roundlara eksik başlıyorsunuz",
    why: "İlk kill rakipten geldiğinde round 4v5 başlar ve kazanma şansı belirgin düşer.",
    steps: [
      "İlk temasa flash ya da bilgi yeteneği olmadan girmeyin.",
      "Her roundda ilk teması kimin alacağını belirleyin; diğerleri beklesin.",
      "Aynı açıya üst üste bakmayın, yerinizi değiştirin.",
    ],
    vodTag: "ilk temas",
  },
  openingWon: {
    title: "5v4'ü kapatamıyorsunuz",
    why: "İlk kill'i aldığınızda round büyük ölçüde sizindir. Kayıp, avantajı bireysel düelloyla geri vermekten gelir.",
    steps: [
      "Savunmada ilk kill'den sonra yerinizde kalın, yeni açı aramayın.",
      "Saldırıda boşalan tarafa birlikte baskı yapın.",
      "Sayı üstünlüğünde kimse tek başına düello almasın.",
    ],
    vodTag: "ilk temas",
  },
  openingLost: {
    title: "İlk ölümden sonra round dağılıyor",
    why: "4v5 kazanılması zor ama imkânsız olmayan bir durum; oranınız olması gerekenin de altında.",
    steps: [
      "İlk ölümden sonra hızlanmayın; bilgi toplayıp yeniden toplanın.",
      "Kalan yetenekleri tek bir hamlede birlikte kullanın.",
      "Ölen oyuncu son gördüğünü kısa ve net söylesin.",
    ],
    vodTag: "iletişim",
  },
  trade: {
    title: "Ölümlerinizin karşılığı alınmıyor",
    why: "Takas edilmeyen her ölüm rakibe bedava sayı üstünlüğü verir.",
    steps: [
      "Herkesin bir takas ortağı olsun; ikili arası mesafe 5 metreyi geçmesin.",
      "Birinci oyuncu girdiğinde ikinci oyuncu aynı anda hareket etsin.",
      "VOD'da karşılıksız ölümleri işaretleyip en yakın arkadaşın nerede olduğuna bakın.",
    ],
    vodTag: "takas",
  },
};

/** Round karşılığı hesaplanamayan bulgular listenin sonunda kalır. */
const UNKNOWN_ROUNDS = 0.02;

const scoreOf = (probability: number, roundsPerMatch: number | null) =>
  probability * (roundsPerMatch ?? UNKNOWN_ROUNDS);

const byScore = (a: Finding, b: Finding) => b.score - a.score;

/**
 * Rapordaki bütün bulgular. Takım, harita ve oyuncu denetimleri tek listede
 * elenir; ayrı ayrı elense her biri kendi yanlış alarmını eklerdi.
 */
export function diagnose(metrics: TeamMetrics, players: readonly PlayerMetrics[]): Finding[] {
  return oneSide(confirmed([...teamChecks(metrics), ...playerChecks(players)])).sort(byScore);
}

const sampleText = (r: Rate, unit: string) => `${r.num}/${r.den} ${unit}`;

const UNIT: Partial<Record<DiagnosedKey, string>> = { trade: "ölüm" };

export const teamFindings = (metrics: TeamMetrics): Finding[] => diagnose(metrics, []);

const teamChecks = (metrics: TeamMetrics): (Check<Finding> | null)[] => [
  ...weakChecks(metrics).map(asFinding),
  ...metrics.maps.flatMap((m) => [weakSide(m), losingMap(m), predictable(m)]),
];

function asFinding(check: Check<Signal> | null): Check<Finding> | null {
  if (!check?.build) return check && { ...check, build: null };
  const { build } = check;
  return { ...check, build: (certainty) => rateFinding(build(certainty)) };
}

function rateFinding(s: Signal): Finding {
  const bench = TEAM_BENCHMARKS[s.key];
  return {
    ...TEAM_ADVICE[s.key],
    id: `team-${s.key}`,
    topic: bench.label,
    value: pct(s.rate.value),
    target: `beklenen ${pct(bench.typical)}`,
    sample: sampleText(s.rate, UNIT[s.key] ?? "round"),
    certainty: s.certainty,
    roundsPerMatch: s.roundsPerMatch,
    score: scoreOf(s.probability, s.roundsPerMatch),
  };
}

/** İki taraf da zayıfsa yalnızca daha çok round kaybettiren gösterilir. */
function oneSide(findings: Finding[]): Finding[] {
  const sides = findings
    .filter((f) => f.id === "team-attack" || f.id === "team-defense")
    .sort(byScore);
  return findings.filter((f) => !sides.slice(1).includes(f));
}

// ─── Harita bulguları ──────────────────────────────────────────────────────

/** Yalnızca o harita oynandığında etkilidir; genel sıralamada yarı ağırlık alır. */
const MAP_WEIGHT = 0.5;
const MIN_SIDE_ROUNDS = 20;
/** Bir haritadaki gerçek fark genelde küçüktür; tahmin %50'ye çekilir. */
const MAP_PRIOR_ROUNDS = 40;

/** Haritada maç başına %50'ye göre kaybedilen tahmini round. */
export const mapLoss = (r: Rate): number =>
  ((0.5 - shrink(r.num, r.den, 0.5, MAP_PRIOR_ROUNDS)) * r.den) / r.matches;

export interface SideGap {
  side: Side;
  weak: Rate;
  strong: Rate;
  /** Farkın gerçek olma olasılığı. */
  probability: number;
  /** Zayıf taraf kendi başına da düşük mü? */
  low: boolean;
}

/**
 * Haritadaki zayıf taraf. İki tarafı da kazanan takımın "çöken" tarafı yoktur;
 * bu yüzden fark kadar zayıf tarafın kendi oranı da önemlidir.
 */
export function sideGap(m: MapMetrics): SideGap | null {
  if (m.attack.den < MIN_SIDE_ROUNDS || m.defense.den < MIN_SIDE_ROUNDS) return null;
  const side: Side = m.attack.value! < m.defense.value! ? "attack" : "defense";
  const [weak, strong] = side === "attack" ? [m.attack, m.defense] : [m.defense, m.attack];
  // Hangi tarafın zayıf olduğuna veriye bakıp karar verildi: iki yönlü sınama gerekir
  const probability = 1 - 2 * (1 - probGap(evidence(strong), evidence(weak)));
  return { side, weak, strong, probability, low: weak.value! < 0.45 };
}

function weakSide(m: MapMetrics): Check<Finding> | null {
  const gap = sideGap(m);
  if (!gap) return null;
  const { probability } = gap;
  const { matches } = gap.weak;
  if (!gap.low) return { probability, matches, build: null };
  const attack = gap.side === "attack";
  const perMatch = mapLoss(gap.weak);
  const build = (certainty: Certainty): Finding => ({
    id: `map-side-${m.map}`,
    topic: m.map,
    title: `${m.map}: ${attack ? "saldırıda" : "savunmada"} zorlanıyorsunuz`,
    value: pct(gap.weak.value),
    target: `${SIDE_LABEL[attack ? "defense" : "attack"].toLocaleLowerCase("tr")} ${pct(gap.strong.value)}`,
    sample: sampleText(gap.weak, "round"),
    why: "Aynı haritada iki taraf arasındaki bu fark, bireysel formdan çok hazırlıkla ilgilidir.",
    steps: attack
      ? [
          `${m.map} için iki hazır hücum ve bir oyalama planı ekleyin.`,
          "Harita kontrolünün hangi bölgede kaybedildiğini VOD'dan bulun.",
          "Seçtiğiniz ajanların saldırı yeteneklerinin yetip yetmediğini kontrol edin.",
        ]
      : [
          `${m.map} savunma yerleşimini değiştirin; rakip hep aynı yerden mi giriyor?`,
          "Bilgi yeteneklerini ilk 15 saniyeye planlayın.",
          "Zayıf siteye ikinci oyuncunun kaç saniyede yetiştiğini ölçün.",
        ],
    certainty,
    roundsPerMatch: perMatch,
    vodTag: "kurulum",
    score: scoreOf(probability, perMatch) * MAP_WEIGHT,
  });
  return { probability, matches, build };
}

function losingMap(m: MapMetrics): Check<Finding> | null {
  if (m.matches < 2 || m.round.value === null) return null;
  const { matches } = m;
  const { num: won, den: played } = evidence(m.round);
  const probability = probBelow(won, played, 0.5);
  if (m.round.value >= 0.45) return { probability, matches, build: null };
  const perMatch = mapLoss(m.round);
  const build = (certainty: Certainty): Finding => ({
    id: `map-round-${m.map}`,
    topic: m.map,
    title: `${m.map} en çok round verdiğiniz haritalardan`,
    value: pct(m.round.value),
    target: "denge %50",
    sample: `${sampleText(m.round, "round")}, ${m.matches} maç`,
    why: "Premier'da haftanın haritası önceden bellidir. Sırası gelmeden hazırlık yapacak vaktiniz var.",
    steps: [
      `${m.map} haftası gelmeden en az iki scrim'i bu haritaya ayırın.`,
      "Ajan seçimini baştan değerlendirin; başka haritadan kopya olmasın.",
      "Playoff'ta yasaklama sırası gelirse bu haritayı ilk sıraya koyun.",
    ],
    certainty,
    roundsPerMatch: perMatch,
    score: scoreOf(probability, perMatch) * MAP_WEIGHT,
  });
  return { probability, matches, build };
}

export const MIN_SITE_SAMPLE = 8;

/** Saldırıların tek bölgeye yığılma olasılığı; eşit dağılımın belirgin üstü. */
export function predictability(m: MapMetrics): number | null {
  if (!m.sites || m.sites.total < MIN_SITE_SAMPLE) return null;
  const { counts, total, sites } = m.sites;
  return probAbove(counts[0].count, total, PREDICTABLE_SHARE_RATIO / sites);
}

function predictable(m: MapMetrics): Check<Finding> | null {
  const probability = predictability(m);
  if (!m.sites || probability === null) return null;
  const { matches } = m;
  const { top, topShare, counts, sites, total } = m.sites;
  const build = (certainty: Certainty): Finding => ({
    id: `map-sites-${m.map}`,
    topic: m.map,
    title: `${m.map}: spike çoğunlukla ${top} bölgesine gidiyor`,
    value: pct(topShare),
    target: `eşit dağılım ${pct(1 / sites)}`,
    sample: `${counts.map((c) => `${c.site}: ${c.count}`).join(", ")}, toplam ${total}`,
    why: "Dikkatli bir rakip bunu ilk yarıda fark eder ve savunmasını o tarafa yığar.",
    steps: [
      "Diğer bölge için en az iki hazır hücum ekleyin.",
      "İlk altı saldırı roundunda bölgeleri bilinçli dağıtın.",
      `${top} bölgesine gidiyormuş gibi yapıp dönen bir plan hazırlayın.`,
    ],
    certainty,
    roundsPerMatch: null,
    score: scoreOf(probability, null),
  });
  return { probability, matches, build };
}

// ─── Oyuncu bulguları ──────────────────────────────────────────────────────

const MIN_ROUNDS = 80;
const MIN_DUELS = 16;
const MIN_DEATHS = 60;
/** İlk ölüm, rol ortalamasının en az bu kadar katı olmalı. */
const EARLY_DEATH_RATIO = 1.3;

export const playerFindings = (players: readonly PlayerMetrics[]): Finding[] =>
  confirmed(playerChecks(players)).sort(byScore);

const playerChecks = (players: readonly PlayerMetrics[]): (Check<Finding> | null)[] =>
  players.flatMap((p) => [earlyDeaths(p), passiveDuelist(p), losingDuels(p), lowKast(p), untraded(p)]);

/** Oran ortalamaya çıksa maç başına değişecek olay sayısı; az veri ortalamaya çekilir. */
const missedPerMatch = (r: Rate, typical: number): number =>
  (Math.abs(typical - shrink(r.num, r.den, typical, PRIOR_ROUNDS)) * r.den) / r.matches;

type PlayerFindingText = Omit<
  Finding,
  "id" | "topic" | "playerId" | "certainty" | "roundsPerMatch" | "score"
>;

function playerCheck(
  p: PlayerMetrics,
  id: string,
  probability: number,
  matches: number,
  /** Sapma, üzerinde durulacak kadar büyük mü? */
  notable: boolean,
  perMatch: number,
  text: PlayerFindingText
): Check<Finding> {
  const build = (certainty: Certainty): Finding => ({
    ...text,
    id: `player-${id}-${p.player.id}`,
    topic: p.player.name,
    playerId: p.player.id,
    certainty,
    roundsPerMatch: perMatch,
    score: scoreOf(probability, perMatch),
  });
  return { probability, matches, build: notable ? build : null };
}

function earlyDeaths(p: PlayerMetrics): Check<Finding> | null {
  const { firstDeath: r, player } = p;
  const typical = ROLE_TYPICAL[player.role].firstDeath;
  if (r.value === null || r.den < MIN_ROUNDS) return null;
  const notable = r.value >= typical * EARLY_DEATH_RATIO;
  const perMatch = missedPerMatch(r, typical) * DEATH_SWING;
  const e = evidence(r);
  return playerCheck(p, "first-death", probAbove(e.num, e.den, typical), r.matches, notable, perMatch, {
    title: `${player.name} rolüne göre çok sık ilk ölüyor`,
    value: pct(r.value),
    target: `${ROLE_LABEL[player.role]} ortalaması ${pct(typical)}`,
    sample: `${r.num} ilk ölüm / ${r.den} round`,
    why: "İlk ölüm takımı roundun kalanında 4v5 bırakır.",
    steps:
      player.role === "duelist"
        ? [
            "Girişten önce flash ya da smoke bekleyin; hazır değilse girmeyin.",
            "Arkanızdaki ikinci oyuncuyla aynı anda hareket edin.",
            "Aynı açıdan iki round üst üste bakmayın.",
          ]
        : [
            "İlk 20 saniyede düello almayın; yetenek kullanıp bilgi verin.",
            "Başlangıç yerinizi bir adım geri çekin.",
            "Duelist'in önünde değil arkasında oynayın.",
          ],
    vodTag: "ilk temas",
  });
}

function passiveDuelist(p: PlayerMetrics): Check<Finding> | null {
  const { firstKill: r, player } = p;
  // Alan açmak yalnızca Duelist'ten beklenir
  if (player.role !== "duelist" || r.value === null || r.den < MIN_ROUNDS) return null;
  const typical = ROLE_TYPICAL.duelist.firstKill;
  const notable = typical - r.value >= 0.03;
  const perMatch = missedPerMatch(r, typical) * DEATH_SWING;
  const e = evidence(r);
  return playerCheck(p, "first-kill", probBelow(e.num, e.den, typical), r.matches, notable, perMatch, {
    title: `${player.name} ${ROLE_LABEL[player.role]} oynuyor ama alan açmıyor`,
    value: pct(r.value),
    target: `${ROLE_LABEL.duelist} ortalaması ${pct(typical)}`,
    sample: `${r.num} ilk kill / ${r.den} round`,
    why: "Bu rolün görevi ilk teması almaktır; almazsa takım siteye bilgisiz ve hazırlıksız girer.",
    steps: [
      "Önce desteği sorgulayın: girişte flash geliyor mu?",
      "Destek varsa her saldırı roundunda bir giriş denemesi hedefleyin.",
      "Rahat değilse Dizilim sayfasındaki rol uyumuna bakıp rol değişikliğini konuşun.",
    ],
    vodTag: "ilk temas",
  });
}

function losingDuels(p: PlayerMetrics): Check<Finding> | null {
  const { openingDuel: r, player } = p;
  if (r.value === null || r.den < MIN_DUELS) return null;
  const notable = 0.5 - r.value >= minGap(0.5);
  // Kaybedilen düello iki yönlüdür: ilk kill yerine ilk ölüm
  const perMatch = missedPerMatch(r, 0.5) * DEATH_SWING * 2;
  const e = evidence(r);
  return playerCheck(p, "duel", probBelow(e.num, e.den, 0.5), r.matches, notable, perMatch, {
    title: `${player.name} açılış düellolarını kaybediyor`,
    value: pct(r.value),
    target: "denge %50",
    sample: `${r.num} kazandı / ${r.den} düello`,
    why: "Bu düellolar roundun gidişatını belirler; kaybedilen her biri sayı eksiği demektir.",
    steps: [
      "Düelloların nereden alındığını VOD'dan çıkarın; hep aynı açı mı?",
      "Önce omuz gösterip atışı boşa çıkarın, sonra bakın.",
      "Flash'ın patladığı anda çıkmayı takım arkadaşıyla çalışın.",
    ],
    vodTag: "ilk temas",
  });
}

function lowKast(p: PlayerMetrics): Check<Finding> | null {
  const { kast, player } = p;
  if (kast.value === null || kast.rounds < MIN_ROUNDS) return null;
  const typical = PLAYER_TYPICAL.kast / 100;
  const helped = Math.round((kast.value / 100) * kast.rounds);
  const r = rate(helped, kast.rounds, kast.matches);
  const notable = typical - kast.value / 100 >= minGap(typical);
  const perMatch = missedPerMatch(r, typical) * DEATH_SWING;
  const e = evidence(r);
  return playerCheck(p, "kast", probBelow(e.num, e.den, typical), r.matches, notable, perMatch, {
    title: `${player.name} çok roundda iz bırakmıyor`,
    value: points(kast.value),
    target: `beklenen ${pct(typical)}`,
    sample: `KAST, ${kast.rounds} round`,
    why: "KAST; kill, asist, hayatta kalma ya da takastan en az birinin olduğu roundların oranıdır.",
    steps: [
      "Her round için tek ve net bir görev verin (ör. şu smoke'u at, şu açıyı tut).",
      "Katkısız 5 roundu izleyin: aksiyondan uzakta mıydı, erken mi öldü?",
      "Takas ortağına yakın oynayın.",
    ],
    vodTag: "kurulum",
  });
}

function untraded(p: PlayerMetrics): Check<Finding> | null {
  const { tradedDeath: r, player } = p;
  const typical = PLAYER_TYPICAL.traded;
  if (r.value === null || r.den < MIN_DEATHS) return null;
  const notable = typical - r.value >= minGap(typical);
  const perMatch = missedPerMatch(r, typical) * DEATH_SWING;
  const e = evidence(r);
  return playerCheck(p, "traded", probBelow(e.num, e.den, typical), r.matches, notable, perMatch, {
    title: `${player.name} yalnız ölüyor`,
    value: pct(r.value),
    target: `beklenen ${pct(typical)}`,
    sample: `${r.num} takas / ${r.den} ölüm`,
    why: "Ölümünün karşılığı alınamıyorsa takım arkadaşlarından kopuk bir yerde demektir.",
    steps: [
      "Oynadığı her noktaya bir takas ortağı atayın.",
      "Ortak yetişemiyorsa o noktayı bırakın.",
      "Tek başına bilgi alacaksa önce yeteneğini kullansın, kendini riske atmasın.",
    ],
    vodTag: "takas",
  });
}

// ─── Haftanın odağı ────────────────────────────────────────────────────────

/** En çok round kazandıracak bulgular; aynı konu ya da oyuncu iki kez gelmez. */
export function weeklyFocus(findings: readonly Finding[], count = 3): Finding[] {
  const picked: Finding[] = [];
  for (const f of [...findings].sort((a, b) => b.score - a.score)) {
    if (picked.some((p) => p.topic === f.topic)) continue;
    picked.push(f);
    if (picked.length === count) break;
  }
  return picked;
}
