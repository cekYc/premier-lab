// Rakip analizi: onların zayıflığı sizin planınız, iki takımın haritaları da
// yasaklama sırası olur.
import { SIDE_LABEL } from "../domain/labels";
import { TEAM_BENCHMARKS } from "./benchmarks";
import { mapLoss, predictability, sideGap, type Finding } from "./findings";
import { pct } from "./format";
import { confirmed, type Certainty, type Check } from "./certainty";
import { strongSignals, weakChecks, type DiagnosedKey, type Signal } from "./signals";
import { normalCdf } from "./stats";
import type { MapMetrics, TeamMetrics } from "./team-metrics";

type PlanAdvice = Pick<Finding, "title" | "why" | "steps">;

const PLAN: Record<DiagnosedKey, PlanAdvice> = {
  attack: {
    title: "Saldırıda zorlanıyorlar",
    why: "Savunma yarınız round biriktirmek için en iyi fırsat.",
    steps: ["Savunmada bilgi yeteneklerini erken kullanıp hücumu yavaşlatın.", "Süre daraldıkça hata yapmalarını bekleyin, öne çıkmayın."],
  },
  defense: {
    title: "Savunmaları açık veriyor",
    why: "Saldırı yarınızda fark açabilirsiniz.",
    steps: ["Taraf seçimi sizdeyse saldırıyla başlamayı düşünün.", "Bildiğiniz hücumları oynayın; yeni şey denemeye gerek yok."],
  },
  pistol: {
    title: "Pistolleri zayıf",
    why: "Yarıya önde ve ekonomik üstünlükle başlama şansı.",
    steps: ["En güvendiğiniz pistol planını oynayın.", "Kazanırsanız sonraki roundda uzak mesafeden, ikişerli oynayın."],
  },
  afterPistol: {
    title: "Pistolü kazansalar da sonrasını veriyorlar",
    why: "Kaybedilen pistolün ardından gelen round tamamen kaybedilmiş sayılmaz.",
    steps: ["Pistol kaybında toplu bir force düşünün.", "Yakın mesafe silahlarıyla dar noktalarda bekleyin."],
  },
  evenBuy: {
    title: "Eşit ekonomide geride kalıyorlar",
    why: "Tam silahlı roundlarda üstünlük sizde olmalı.",
    steps: ["Ekonominizi koruyun; riskli force yapmayın.", "Oyunu standart hücum ve yerleşimlerle uzatın."],
  },
  full: {
    title: "Full buy roundlarında geride kalıyorlar",
    why: "Tam silahlı roundlarda üstünlük sizde olmalı.",
    steps: ["Ekonominizi koruyun; riskli force yapmayın.", "Bildiğiniz hücum ve yerleşimlerle oynayın."],
  },
  force: {
    title: "Force roundlarını kazanamıyorlar",
    why: "Yarım ekonomiyle zorladıklarında size hem round hem ekonomi üstünlüğü verirler.",
    steps: ["Force beklediğiniz roundda uzak mesafeden oynayın.", "Silah kaybetmemeye bakın; round zaten sizden yana."],
  },
  antiEco: {
    title: "Eco'ya round kaptırıyorlar",
    why: "Silahsız roundlarınız bile kazanılabilir.",
    steps: ["Eco'da dağılmayın; tek noktaya birlikte yığılın.", "Düşen silahları hedefleyin."],
  },
  postPlant: {
    title: "Spike'ı kurduktan sonra dağılıyorlar",
    why: "Site düştüğünde round bitmiş değil.",
    steps: ["Retake için bir smoke ve bir flash saklayın.", "Toplanıp iki yönden aynı anda girin."],
  },
  retake: {
    title: "Retake'leri zayıf",
    why: "Spike'ı kurmanız çoğu zaman yeterli olacak.",
    steps: ["Kill aramak yerine siteyi hızlı alıp spike'ı kurun.", "Yetenekleri plant sonrasına saklayın."],
  },
  openingRate: {
    title: "İlk teması kaybediyorlar",
    why: "Erken baskı sizi 5v4'e taşıyabilir.",
    steps: ["Desteği hazır bir erken düello planlayın.", "İlk kill gelirse hemen toplanın, avantajı riske atmayın."],
  },
  openingWon: {
    title: "5v4'ü kapatamıyorlar",
    why: "İlk ölümü verseniz de round sürüyor.",
    steps: ["Eksik kaldığınızda sakinleşin ve yeniden toplanın.", "Tek tek üstünüze gelmelerini bekleyip takas alın."],
  },
  openingLost: {
    title: "Geriye düşünce toparlanamıyorlar",
    why: "İlk kill bu rakibe karşı normalden daha değerli.",
    steps: ["En iyi giriş oyuncunuza ilk temasta destek verin.", "İlk kill'den sonra oyunu yavaşlatın; hatayı onlar yapsın."],
  },
  trade: {
    title: "Birbirlerinden kopuk oynuyorlar",
    why: "Yalnız kalan oyuncularını karşılıksız düşürebilirsiniz.",
    steps: ["İki noktadan aynı anda baskı kurup oyuncuları ayırın.", "Kill aldıktan sonra geri çekilin; takasa izin vermeyin."],
  },
};

/** Rakibin istatistikçe belirgin zayıflıklarından oyun planı. */
export function gamePlan(them: TeamMetrics): Finding[] {
  const rates = weakChecks(them).map((check): Check<Finding> | null => {
    if (!check?.build) return check && { ...check, build: null };
    const { build } = check;
    return { ...check, build: (certainty) => ratePlan(build(certainty)) };
  });
  const maps = them.maps.flatMap((m) => [weakSidePlan(m), sitePlan(m)]);
  return confirmed([...rates, ...maps]).sort((a, b) => b.score - a.score);
}

function ratePlan(s: Signal): Finding {
  const bench = TEAM_BENCHMARKS[s.key];
  return {
    ...PLAN[s.key],
    id: `plan-${s.key}`,
    topic: bench.label,
    value: pct(s.rate.value),
    target: `beklenen ${pct(bench.typical)}`,
    sample: `${s.rate.num}/${s.rate.den}`,
    certainty: s.certainty,
    roundsPerMatch: s.roundsPerMatch,
    score: s.probability * s.roundsPerMatch,
  };
}

function weakSidePlan(m: MapMetrics): Check<Finding> | null {
  const gap = sideGap(m);
  if (!gap) return null;
  const { probability } = gap;
  const { matches } = gap.weak;
  if (!gap.low) return { probability, matches, build: null };
  const attack = gap.side === "attack";
  const perMatch = mapLoss(gap.weak);
  return {
    probability,
    matches,
    build: (certainty) => ({
      id: `plan-side-${m.map}`,
      topic: m.map,
      title: `${m.map}: ${attack ? "saldırıları" : "savunmaları"} zayıf`,
      value: pct(gap.weak.value),
      target: `${SIDE_LABEL[attack ? "defense" : "attack"].toLocaleLowerCase("tr")} ${pct(gap.strong.value)}`,
      sample: `${gap.weak.num}/${gap.weak.den} round`,
      why: attack ? "Savunma yarınızda round biriktirin." : "Saldırı yarınızda fark açın.",
      steps: attack
        ? ["Bilgi yeteneklerini erken kullanın.", "Hücumlarını yavaşlatın, süreyle oynatın."]
        : ["Taraf seçimi sizdeyse saldırıyla başlayın.", "Hazır hücumlarınızı erken gösterin."],
      certainty,
      roundsPerMatch: perMatch,
      score: probability * perMatch * 0.5,
    }),
  };
}

function sitePlan(m: MapMetrics): Check<Finding> | null {
  const probability = predictability(m);
  if (!m.sites || probability === null) return null;
  const { top, topShare, counts, total } = m.sites;
  return {
    probability,
    matches: m.matches,
    build: (certainty) => ({
      id: `plan-sites-${m.map}`,
      topic: m.map,
      title: `${m.map}: spike'ı çoğunlukla ${top} bölgesine kuruyorlar`,
      value: pct(topShare),
      target: `${top} bölgesi`,
      sample: `${counts.map((c) => `${c.site}: ${c.count}`).join(", ")}, toplam ${total}`,
      why: "Savunma yerleşiminizi bu eğilime göre ağırlıklandırabilirsiniz.",
      steps: [
        `${top} tarafına fazladan bir oyuncu ya da yetenek koyun.`,
        "Diğer bölgeden gelen ilk seste hemen dönmeyin; önce spike'ı görün.",
      ],
      certainty,
      roundsPerMatch: null,
      score: probability * 0.02,
    }),
  };
}

/** Rakibin iyi yaptıkları: planı bunlara karşı kurun. */
export const threats = (them: TeamMetrics): Signal[] =>
  strongSignals(them)
    .filter((s) => s.certainty !== "düşük")
    .slice(0, 4);

// ─── Harita yasaklama ──────────────────────────────────────────────────────

export type Verdict = "ban" | "keep" | "neutral";

export interface MapAdvice {
  map: string;
  verdict: Verdict;
  /** Bizim lehimize tahmini round kazanma farkı (−1…1). */
  edge: number;
  /** Kararın kesinliği; belirsizde null. */
  certainty: Certainty | null;
  ours: MapMetrics | null;
  theirs: MapMetrics | null;
  reason: string;
}

// Tek maç bir haritayı "iyi" yapmaz: her takım %50'ye, yaklaşık iki maçlık
// (40 round) ağırlıkla çekilir.
const PRIOR_ROUNDS = 40;
const MIN_EDGE = 0.03;
const MIN_PROBABILITY = 0.85;
/** Karar için takımlardan en az biri haritayı bu kadar oynamış olmalı. */
const MIN_MAP_MATCHES = 2;

/**
 * Havuzdaki haritaları round kazanma oranlarına göre karşılaştırır. Maç galibiyeti
 * değil round kullanılır: 3 maçta 3 sonuç vardır ama 60'tan fazla round.
 */
export function mapAdvice(us: TeamMetrics, them: TeamMetrics, pool: readonly string[]): MapAdvice[] {
  const find = (t: TeamMetrics, map: string) => t.maps.find((m) => m.map === map) ?? null;
  const rows = pool.map((map): MapAdvice => {
    const ours = find(us, map);
    const theirs = find(them, map);
    const a = posterior(ours);
    const b = posterior(theirs);
    const edge = a.mean - b.mean;
    const probability = normalCdf(Math.abs(edge) / Math.sqrt(a.variance + b.variance));
    const played = Math.max(ours?.matches ?? 0, theirs?.matches ?? 0);
    const clear =
      played >= MIN_MAP_MATCHES && Math.abs(edge) >= MIN_EDGE && probability >= MIN_PROBABILITY;
    return {
      map,
      verdict: !clear ? "neutral" : edge > 0 ? "keep" : "ban",
      edge,
      certainty: !clear ? null : probability >= 0.95 ? "orta" : "düşük",
      ours,
      theirs,
      reason: reasonFor(ours, theirs),
    };
  });
  const order: Record<Verdict, number> = { ban: 0, keep: 1, neutral: 2 };
  // Her grupta en net karar en üstte: ilk yasaklanacak harita ilk sırada
  return rows.sort(
    (x, y) => order[x.verdict] - order[y.verdict] || Math.abs(y.edge) - Math.abs(x.edge)
  );
}

function posterior(m: MapMetrics | null): { mean: number; variance: number } {
  const won = (m?.round.num ?? 0) + PRIOR_ROUNDS / 2;
  const played = (m?.round.den ?? 0) + PRIOR_ROUNDS;
  const mean = won / played;
  return { mean, variance: (mean * (1 - mean)) / (played + 1) };
}

function reasonFor(ours: MapMetrics | null, theirs: MapMetrics | null): string {
  const side = (label: string, m: MapMetrics | null) =>
    m
      ? `${label} ${m.matches} maçta roundların ${pct(m.round.value)} kadarını aldı`
      : `${label} bu haritada kayıtlı maçı yok`;
  if (!ours && !theirs) return "İki takımın da bu haritada kayıtlı maçı yok.";
  return `${side("Takımınız", ours)}; ${side("rakip", theirs)}.`
    .replace("Takımınız bu haritada", "Takımınızın bu haritada")
    .replace("rakip bu haritada", "rakibin bu haritada");
}
