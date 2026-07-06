// ─── Rakip scouting motoru ─────────────────────────────────────────────────
// Aynı metrik motorunu rakip verisine çalıştırır ama çıktıyı tersinden yazar:
// rakibin zayıflığı = sizin oyun planınız. Ayrıca iki takımın harita
// metriklerini karşılaştırıp veto (pick/ban) önerisi üretir.
// Teşhis motoruyla aynı ilke: örneklem yoksa konuşma.

import { num, pct, Stat, TeamMetrics } from "./metrics";
import { BENCHMARKS, Confidence, Finding } from "./weaknesses";

const confidenceOf = (den: number): Confidence =>
  den >= 30 ? "yüksek" : den >= 12 ? "orta" : "düşük";

const confW: Record<Confidence, number> = { yüksek: 1, orta: 0.75, düşük: 0.45 };

function tip(
  arr: Finding[],
  f: Omit<Finding, "score" | "confidence" | "scope"> & { den: number; gap: number }
) {
  if (f.den < 6) return;
  const confidence = confidenceOf(f.den);
  arr.push({
    ...f,
    scope: "team",
    confidence,
    score: (f.severity + Math.min(f.gap * 4, 2)) * confW[confidence],
  });
}

const sevByGap = (gap: number): 1 | 2 | 3 => (gap >= 0.15 ? 3 : gap >= 0.07 ? 2 : 1);

// Rakip metriklerinden sömürü planı: severity burada "fırsatın büyüklüğü".
export function exploitTips(them: TeamMetrics): Finding[] {
  const out: Finding[] = [];
  const below = (s: Stat, bench: number) =>
    s.value !== null && s.den >= 6 && s.value < bench;

  if (below(them.pistolWR, BENCHMARKS.pistolWR)) {
    const gap = BENCHMARKS.pistolWR - them.pistolWR.value!;
    tip(out, {
      id: "ex-pistol", category: "Pistol", severity: sevByGap(gap),
      den: them.pistolWR.den, gap,
      title: "Pistol roundları zayıf — yarıya önde başlayın",
      evidence: `Pistol WR'ları ${pct(them.pistolWR.value)} (${them.pistolWR.num}/${them.pistolWR.den}). Pistol kaybeden taraf çoğu zaman ilk 3 roundu verir.`,
      action: "En güvendiğiniz pistol setinizi oynayın, riskli deneme yapmayın — standart yeterli. Pistol sonrası bonus roundda disiplinli anti-eco: mesafe + birlikte tutuş, agresyon şart değil.",
    });
  }

  if (below(them.retakeWR, BENCHMARKS.retakeWR + 0.08)) {
    const gap = BENCHMARKS.retakeWR + 0.08 - them.retakeWR.value!;
    tip(out, {
      id: "ex-retake", category: "Site alma", severity: sevByGap(gap),
      den: them.retakeWR.den, gap,
      title: "Retake'leri kötü — site aldınız mı round sizin",
      evidence: `Retake WR'ları ${pct(them.retakeWR.value)} (${them.retakeWR.num}/${them.retakeWR.den}). Plant sonrası roundu geri alamıyorlar.`,
      action: "Attack'ta hedef net: hızlı ve temiz site alıp plant atın, kill peşinde koşmayın. Plant sonrası standart crossfire kurulumu yeterli — onlar retake'e girdikçe round kazanırsınız. Utility'yi execute'a değil post-plant'e saklamak bile mantıklı.",
    });
  }

  if (below(them.postPlantWR, BENCHMARKS.postPlantWR)) {
    const gap = BENCHMARKS.postPlantWR - them.postPlantWR.value!;
    tip(out, {
      id: "ex-postplant", category: "Retake fırsatı", severity: sevByGap(gap),
      den: them.postPlantWR.den, gap,
      title: "Post-plant'leri gevşek — retake'ten korkmayın",
      evidence: `Plant attıkları roundların yalnızca ${pct(them.postPlantWR.value)}'ini kazanıyorlar (${them.postPlantWR.num}/${them.postPlantWR.den}); beklenti ≥${pct(BENCHMARKS.postPlantWR)}.`,
      action: "Savunmada site düştüğünde panik satış yapmayın — toplanıp utility ile retake girin, istatistik sizden yana. Post-plant pozisyonları büyük ihtimalle standart; VOD'dan 1-2 tekrarlayan pozisyon çıkarıp pre-aim çalışın.",
    });
  }

  if (below(them.tradeEfficiency, BENCHMARKS.tradeEfficiency)) {
    const gap = BENCHMARKS.tradeEfficiency - them.tradeEfficiency.value!;
    tip(out, {
      id: "ex-trade", category: "Duello düzeni", severity: sevByGap(gap),
      den: them.tradeEfficiency.den, gap,
      title: "Takas düzenleri yok — izole duellolar açın",
      evidence: `Ölümlerinin yalnızca ${pct(them.tradeEfficiency.value)}'i takas ediliyor (${them.tradeEfficiency.num}/${them.tradeEfficiency.den}). Tek tek ölüyorlar.`,
      action: "Aynı anda iki noktadan baskı kurun (split): kopuk oynayan oyuncuları izole edip bedava kill alın. İlk kill'i aldıktan sonra geri çekilin — takas gelmiyorsa sayı avantajını riske atmanın gereği yok.",
    });
  }

  if (below(them.fkRoundWR, BENCHMARKS.fkRoundConv)) {
    const gap = BENCHMARKS.fkRoundConv - them.fkRoundWR.value!;
    tip(out, {
      id: "ex-fkconv", category: "Soğukkanlılık", severity: sevByGap(gap),
      den: them.fkRoundWR.den, gap,
      title: "İlk kill'i alsalar da roundu kapatamıyorlar",
      evidence: `FK aldıkları roundların yalnızca ${pct(them.fkRoundWR.value)}'ini kazanıyorlar (${them.fkRoundWR.num}/${them.fkRoundWR.den}). Avantajı yönetemiyorlar.`,
      action: "İlk ölümde round'dan çıkmayın — 4v5'i sakin oynayın, geri toparlıyorlar sanmayın çünkü toparlayamıyorlar. Adam eksik roundlarda pasif tempo + geç execute deneyin.",
    });
  }

  // Harita bazlı: zayıf taraf, kayıp haritalar ve okunabilirlik
  for (const m of them.maps) {
    if (
      m.attackWR.value !== null && m.defenseWR.value !== null &&
      m.attackWR.den >= 12 && m.defenseWR.den >= 12
    ) {
      const gap = Math.abs(m.attackWR.value - m.defenseWR.value);
      if (gap >= BENCHMARKS.sideGap) {
        const weak = m.attackWR.value < m.defenseWR.value ? "attack" : "defense";
        const weakStat = weak === "attack" ? m.attackWR : m.defenseWR;
        tip(out, {
          id: `ex-side-${m.map}`, category: "Harita/Taraf", severity: sevByGap(gap - 0.05),
          den: weakStat.den, gap,
          title: `${m.map}: ${weak === "attack" ? "saldırıları" : "savunmaları"} çöküyor`,
          evidence: `${m.map} ${weak} WR'ları ${pct(weakStat.value)} (${weakStat.num}/${weakStat.den}); diğer taraf ${pct(weak === "attack" ? m.defenseWR.value : m.attackWR.value)}.`,
          action: weak === "defense"
            ? `${m.map}'te kendi attack yarınızı maksimize edin: ilk yarıyı attack başlarsanız erken fark açın; savunmalarını erken map kontrolüyle ezin. Uzarsa OT'de attack tercih edin.`
            : `${m.map}'te savunmanız rahat olacak: agresif info utility ile saldırılarını daha da yavaşlatın, geri çekilmeyin. Kendi attack roundlarınızda normal oyununuz yeterli.`,
        });
      }
    }
    if (
      m.topSiteShare !== null && m.topSite !== null &&
      m.topSiteShare >= BENCHMARKS.predictability - 0.04 &&
      Object.values(m.siteHits).reduce((a, b) => a + b, 0) >= 8
    ) {
      const gap = m.topSiteShare - (BENCHMARKS.predictability - 0.04);
      tip(out, {
        id: `ex-pred-${m.map}`, category: "Okunabilirlik", severity: sevByGap(gap + 0.05),
        den: Object.values(m.siteHits).reduce((a, b) => a + b, 0), gap,
        title: `${m.map}'te saldırıları okunuyor: ${m.topSite} site`,
        evidence: `Saldırılarının ${pct(m.topSiteShare)}'i ${m.topSite} site'a (dağılım: ${Object.entries(m.siteHits).map(([s, n]) => `${s}:${n}`).join(", ")}).`,
        action: `${m.map} savunmasında ${m.topSite} ağırlıklı setup kurun: fazladan bir oyuncu + utility ${m.topSite}'a. Rotasyonu geç yapın — fake ihtimalleri düşük, istatistik ${m.topSite} diyor. Retake utility'sini de ${m.topSite} için planlayın.`,
      });
    }
  }

  return out.sort((a, b) => b.score - a.score);
}

// ─── Veto önerisi ──────────────────────────────────────────────────────────

export interface VetoAdvice {
  map: string;
  verdict: "PICK" | "BAN" | "NÖTR";
  ourWR: number | null;   // maç bazlı
  ourMatches: number;
  theirWR: number | null;
  theirMatches: number;
  edge: number | null;    // ourWR - theirWR
  reason: string;
  confidence: Confidence;
}

export function buildVeto(us: TeamMetrics, them: TeamMetrics): VetoAdvice[] {
  const maps = new Set<string>([
    ...us.maps.map((m) => m.map),
    ...them.maps.map((m) => m.map),
  ]);

  const rows: VetoAdvice[] = [...maps].map((map) => {
    const o = us.maps.find((m) => m.map === map);
    const t = them.maps.find((m) => m.map === map);
    const ourWR = o ? o.winRate : null;
    const theirWR = t ? t.winRate : null;
    const ourMatches = o?.matches ?? 0;
    const theirMatches = t?.matches ?? 0;
    const edge = ourWR !== null && theirWR !== null ? ourWR - theirWR : null;
    // güven: iki tarafın round örneklemine bakar (maç*24 kabaca)
    const sample = Math.min(ourMatches, theirMatches) * 12;
    const confidence = confidenceOf(sample);

    let verdict: VetoAdvice["verdict"] = "NÖTR";
    let reason: string;

    if (edge === null) {
      if (theirWR !== null && theirWR >= 0.6 && theirMatches >= 2) {
        verdict = "BAN";
        reason = `Sizde veri yok; onlarda WR ${pct(theirWR)} (${theirMatches} maç) — bilinmeyene karşı güçlü haritaya girmeyin.`;
      } else if (ourWR !== null && ourWR >= 0.6 && ourMatches >= 2) {
        verdict = "PICK";
        reason = `Onlarda veri yok; sizde WR ${pct(ourWR)} (${ourMatches} maç) — konfor haritanız.`;
      } else {
        reason = "İki taraf için de yeterli veri yok.";
      }
    } else if (edge >= 0.15 && ourMatches >= 2) {
      verdict = "PICK";
      reason = `Sizde ${pct(ourWR)} (${ourMatches} maç), onlarda ${pct(theirWR)} (${theirMatches} maç) → ${num(edge * 100, 0)} puan avantaj.`;
    } else if (edge <= -0.15 && theirMatches >= 2) {
      verdict = "BAN";
      reason = `Onlarda ${pct(theirWR)} (${theirMatches} maç), sizde ${pct(ourWR)} (${ourMatches} maç) → burada oynamayın.`;
    } else {
      reason = `Denk: siz ${pct(ourWR)}, onlar ${pct(theirWR)}. Taraf seçimi ve günlük forma göre karar verin.`;
    }

    // Taraf notu: rakibin çöken tarafı pick gerekçesini güçlendirir
    if (t && t.attackWR.value !== null && t.defenseWR.value !== null) {
      const sideGap = Math.abs(t.attackWR.value - t.defenseWR.value);
      if (sideGap >= BENCHMARKS.sideGap) {
        const weak = t.attackWR.value < t.defenseWR.value ? "attack" : "defense";
        reason += ` Ek: bu haritada ${weak === "attack" ? "saldırıları" : "savunmaları"} zayıf (${pct(weak === "attack" ? t.attackWR.value : t.defenseWR.value)}).`;
      }
    }

    return { map, verdict, ourWR, ourMatches, theirWR, theirMatches, edge, reason, confidence };
  });

  const order = { PICK: 0, NÖTR: 1, BAN: 2 } as const;
  return rows.sort(
    (a, b) => order[a.verdict] - order[b.verdict] || (b.edge ?? 0) - (a.edge ?? 0)
  );
}
