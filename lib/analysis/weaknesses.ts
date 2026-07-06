// ─── Zayıflık teşhis motoru ────────────────────────────────────────────────
// Her bulgu: kanıt (sayılarla) + somut aksiyon + örneklem güveni.
// Felsefe: "Bu sayı ne anlatıyor ve ne yapmam gerekiyor?" sorusuna cevabı
// olmayan hiçbir şey buradan çıkmaz. Küçük örneklem (den<6) hiç konuşmaz.

import { num, pct, PlayerMetrics, ROLE_EXPECTATIONS, Stat, TeamMetrics } from "./metrics";

export type Confidence = "düşük" | "orta" | "yüksek";

export interface Finding {
  id: string;
  scope: "team" | "player";
  playerId?: string;
  playerName?: string;
  severity: 1 | 2 | 3; // 3 = kritik
  category: string;
  title: string;
  evidence: string;
  action: string;
  confidence: Confidence;
  score: number; // sıralama için: severity + gap + güven
}

const confidenceOf = (den: number): Confidence =>
  den >= 30 ? "yüksek" : den >= 12 ? "orta" : "düşük";

const confW: Record<Confidence, number> = { yüksek: 1, orta: 0.75, düşük: 0.45 };

// Referans eşikler — topluluk/tier kıyaslarına dayalı yaklaşık değerler.
// Kaynak bağımsız; takım kendi lig seviyesine göre ayarlayabilir.
export const BENCHMARKS = {
  pistolWR: 0.45,
  fullBuyWR: 0.5,
  forceWR: 0.28,
  postPlantWR: 0.55,
  retakeWR: 0.22,
  afterPistolWR: 0.7,
  tradeEfficiency: 0.38,
  fkRoundConv: 0.65,
  fkRate: 0.47,
  sideGap: 0.18,
  mapWR: 0.4,
  predictability: 0.62, // topSiteShare eşiği
  kastMin: 62,
  tradedDeathMin: 0.3,
  duelistFkMin: 0.09,
};

function push(
  arr: Finding[],
  f: Omit<Finding, "score" | "confidence"> & { den: number; gap: number }
) {
  if (f.den < 6) return; // örneklem yoksa konuşma
  const confidence = confidenceOf(f.den);
  arr.push({
    ...f,
    confidence,
    score: (f.severity + Math.min(f.gap * 4, 2)) * confW[confidence],
  });
}

const sevByGap = (gap: number): 1 | 2 | 3 => (gap >= 0.15 ? 3 : gap >= 0.07 ? 2 : 1);

export function diagnoseTeam(tm: TeamMetrics): Finding[] {
  const out: Finding[] = [];
  const below = (s: Stat, bench: number) =>
    s.value !== null && s.den >= 6 && s.value < bench;

  if (below(tm.pistolWR, BENCHMARKS.pistolWR)) {
    const gap = BENCHMARKS.pistolWR - tm.pistolWR.value!;
    push(out, {
      id: "team-pistol", scope: "team", category: "Pistol",
      severity: sevByGap(gap), den: tm.pistolWR.den, gap,
      title: "Pistol roundları kaybediyorsunuz",
      evidence: `Pistol WR ${pct(tm.pistolWR.value)} (${tm.pistolWR.num}/${tm.pistolWR.den}). Sağlıklı eşik ~${pct(BENCHMARKS.pistolWR)}. Pistol kaybı çoğu zaman 2. ve 3. roundu da götürür (ekonomi zinciri).`,
      action: "Harita başına 2 sabit pistol planı çalışın: attack için default + hızlı site hit, defense için stack/retake seti. Haftada 2×20 dk yalnızca pistol scrim (custom, 1-3-1 varyasyonlarıyla). Sheriff/Frenzy tercihi rolü olan oyuncularla netleştirin.",
    });
  }

  if (below(tm.afterPistolWR, BENCHMARKS.afterPistolWR)) {
    const gap = BENCHMARKS.afterPistolWR - tm.afterPistolWR.value!;
    push(out, {
      id: "team-antieco", scope: "team", category: "Anti-eco",
      severity: sevByGap(gap), den: tm.afterPistolWR.den, gap,
      title: "Kazanılan pistol sonrası bonus roundu kaçırıyorsunuz",
      evidence: `Pistol kazanımı sonrası 2. round WR ${pct(tm.afterPistolWR.value)} (${tm.afterPistolWR.num}/${tm.afterPistolWR.den}); beklenti ≥${pct(BENCHMARKS.afterPistolWR)}. Rakip eco/force'una round vermek pistol kazanmanın değerini siliyor.`,
      action: "Anti-eco protokolü: mesafeyi koru, birlikte tut, shotgun/rush hattlarına karşı utility ayır (1 flash + 1 molly rezerve). Anti-eco'da site içinde değil, uzak açılardan oynayın; hiç kimse tek başına köşe temizlemesin.",
    });
  }

  if (below(tm.buyWR.full, BENCHMARKS.fullBuyWR)) {
    const gap = BENCHMARKS.fullBuyWR - tm.buyWR.full.value!;
    push(out, {
      id: "team-fullbuy", scope: "team", category: "Full-buy",
      severity: sevByGap(gap), den: tm.buyWR.full.den, gap,
      title: "Full-buy roundlarında altta kalıyorsunuz",
      evidence: `Full-buy WR ${pct(tm.buyWR.full.value)} (${tm.buyWR.full.num}/${tm.buyWR.full.den}); eşit ekonomide ≥${pct(BENCHMARKS.fullBuyWR)} beklenir. Silah avantajı sorunu değil, mid-round karar/execute sorunu demektir.`,
      action: "Full-buy kayıplarının VOD'unu tarayın: kayıplar execute öncesi mi (map kontrolü kaybı), execute sırasında mı (utility senkronu), post-plant'te mi? Baskın olan faza tek bir düzeltme protokolü yazın ve 1 hafta yalnız onu çalışın.",
    });
  }

  if (below(tm.buyWR.force, BENCHMARKS.forceWR) && tm.buyWR.force.den >= 8) {
    const gap = BENCHMARKS.forceWR - tm.buyWR.force.value!;
    push(out, {
      id: "team-force", scope: "team", category: "Ekonomi",
      severity: sevByGap(gap * 0.8), den: tm.buyWR.force.den, gap,
      title: "Force-buy'larınız para yakıyor",
      evidence: `Force WR ${pct(tm.buyWR.force.value)} (${tm.buyWR.force.num}/${tm.buyWR.force.den}); ~${pct(BENCHMARKS.forceWR)} altı force, sonraki full-buy'ı da bozar (çifte kayıp).`,
      action: "Force kararını IGL'e sabitleyin: yalnızca (a) pistol sonrası 2. round bonus kırma ve (b) 12. round gibi yüksek değerli anlarda force. Diğer durumlarda full eco + 5'li tasarruf. 'Yarım buy' (3 kişi silahlı 2 kişi eco) yasak.",
    });
  }

  if (below(tm.postPlantWR, BENCHMARKS.postPlantWR)) {
    const gap = BENCHMARKS.postPlantWR - tm.postPlantWR.value!;
    push(out, {
      id: "team-postplant", scope: "team", category: "Post-plant",
      severity: sevByGap(gap), den: tm.postPlantWR.den, gap,
      title: "Spike diktiğiniz roundları geri veriyorsunuz",
      evidence: `Post-plant WR ${pct(tm.postPlantWR.value)} (${tm.postPlantWR.num}/${tm.postPlantWR.den}); plant sonrası saldıran taraf avantajlıdır, ≥${pct(BENCHMARKS.postPlantWR)} beklenir.`,
      action: "Her haritada 2 post-plant seti ezberleyin: kim nereye çekilir, crossfire nerede kurulur, molly/lineup kimde. Retake başlarken geri çekil-sonra-geri-gir (re-aggress) prensibini çalışın; site içinde ölmek yerine zaman satın alın.",
    });
  }

  if (below(tm.retakeWR, BENCHMARKS.retakeWR)) {
    const gap = BENCHMARKS.retakeWR - tm.retakeWR.value!;
    push(out, {
      id: "team-retake", scope: "team", category: "Retake",
      severity: sevByGap(gap), den: tm.retakeWR.den, gap,
      title: "Retake'leriniz başarısız",
      evidence: `Retake WR ${pct(tm.retakeWR.value)} (${tm.retakeWR.num}/${tm.retakeWR.den}); makul taban ~${pct(BENCHMARKS.retakeWR)}. Not: asıl soru retake sayısının kendisi de olabilir — site bu kadar sık düşüyorsa savunma kurgusu da masada.`,
      action: "Retake protokolü: asla tek tek girme, toplan-utility-birlikte gir. Defuse'a oynayın, kill'e değil (3v2'de bile hedef spike). Site düşme sayısı yüksekse ayrıca savunma setuplarını (crossfire + erken info utility) gözden geçirin.",
    });
  }

  if (below(tm.tradeEfficiency, BENCHMARKS.tradeEfficiency)) {
    const gap = BENCHMARKS.tradeEfficiency - tm.tradeEfficiency.value!;
    push(out, {
      id: "team-trade", scope: "team", category: "Trade",
      severity: sevByGap(gap), den: tm.tradeEfficiency.den, gap,
      title: "Ölümleriniz takas edilmiyor — tek tek eriyorsunuz",
      evidence: `Trade verimi ${pct(tm.tradeEfficiency.value)} (takas edilen ölüm ${tm.tradeEfficiency.num}/${tm.tradeEfficiency.den}); iyi takımlarda ≥${pct(BENCHMARKS.tradeEfficiency)}. Takassız her ölüm bedava sayı avantajıdır.`,
      action: "İkili (buddy) sistemi kurun: haritada kimse tek koridor tutmasın, her oyuncunun 'takasçısı' belli olsun. Scrimde kural: entry ile ikinci oyuncu arası mesafe max 5 metre. VOD'da takassız ölümleri işaretleyip oyuncu başına sayı verin.",
    });
  }

  if (below(tm.fkRoundWR, BENCHMARKS.fkRoundConv)) {
    const gap = BENCHMARKS.fkRoundConv - tm.fkRoundWR.value!;
    push(out, {
      id: "team-fkconv", scope: "team", category: "Round kapama",
      severity: sevByGap(gap), den: tm.fkRoundWR.den, gap,
      title: "İlk kill'i alıp roundu kapatamıyorsunuz",
      evidence: `FK aldığınız roundların yalnızca ${pct(tm.fkRoundWR.value)}'ini kazanıyorsunuz (${tm.fkRoundWR.num}/${tm.fkRoundWR.den}); 5v4 avantajı ≥${pct(BENCHMARKS.fkRoundConv)} kazandırmalı. Avantajı aceleyle veya pasiflikle geri veriyorsunuz.`,
      action: "FK sonrası tek karar kuralı: attack'ta FK geldiyse 10 sn içinde hızlan (map kontrolünü büyüt), defense'te FK geldiyse pozisyonu KORU, peek atma. Bu iki cümleyi takım kuralı yapın ve scrimde ihlalleri sayın.",
    });
  }

  if (tm.fkRate.value !== null && tm.fkRate.den >= 20 && tm.fkRate.value < BENCHMARKS.fkRate) {
    const gap = BENCHMARKS.fkRate - tm.fkRate.value;
    push(out, {
      id: "team-fkrate", scope: "team", category: "Açılış duelloları",
      severity: sevByGap(gap), den: tm.fkRate.den, gap,
      title: "Açılış duellolarını kaybediyorsunuz",
      evidence: `Roundların yalnızca ${pct(tm.fkRate.value)}'inde ilk kill sizde (${tm.fkRate.num}/${tm.fkRate.den}). Çoğu round 4v5 başlıyor.`,
      action: "İlk temas planını netleştirin: kim, hangi utility ile duello alıyor? Kuru peek yasak — her açılış duellosu flash/info utility arkasından. Entry oyuncusunun duello noktalarını rakip tarafından tahmin edilemeyecek şekilde rotasyonlayın.",
    });
  }

  // Harita bazlı: zayıf taraf ve tahmin edilebilirlik
  for (const m of tm.maps) {
    if (
      m.attackWR.value !== null && m.defenseWR.value !== null &&
      m.attackWR.den >= 12 && m.defenseWR.den >= 12
    ) {
      const gap = Math.abs(m.attackWR.value - m.defenseWR.value);
      if (gap >= BENCHMARKS.sideGap) {
        const weak = m.attackWR.value < m.defenseWR.value ? "attack" : "defense";
        const weakStat = weak === "attack" ? m.attackWR : m.defenseWR;
        push(out, {
          id: `map-side-${m.map}`, scope: "team", category: "Harita/Taraf",
          severity: sevByGap(gap - 0.08), den: weakStat.den, gap,
          title: `${m.map}: ${weak === "attack" ? "saldırı" : "savunma"} tarafınız çöküyor`,
          evidence: `${m.map} ${weak} WR ${pct(weakStat.value)} (${weakStat.num}/${weakStat.den}); diğer taraf ${pct(weak === "attack" ? m.defenseWR.value : m.attackWR.value)}. ${pct(gap)} fark tesadüf değil, sistematik.`,
          action: weak === "attack"
            ? `${m.map} saldırı default'unuzu yeniden kurun: erken map kontrolü hangi bölgede kayboluyor (VOD)? 2 yeni execute seti + 1 mid-round rotasyon planı ekleyin. Comp'un attack utility'si yeterli mi kontrol edin.`
            : `${m.map} savunma setuplarını değiştirin: rakipler aynı yerden mi giriyor? İlk temas pozisyonlarını off-angle/rotasyonlu kurun, info utility'yi (recon/trip/cam) ilk 15 saniyeye planlayın, retake yerine erken müdahale deneyin.`,
        });
      }
    }
    if (m.matches >= 3 && m.winRate < BENCHMARKS.mapWR) {
      const gap = BENCHMARKS.mapWR - m.winRate;
      push(out, {
        id: `map-wr-${m.map}`, scope: "team", category: "Harita havuzu",
        severity: sevByGap(gap), den: m.matches * 2, gap,
        title: `${m.map} sizin için kayıp haritası`,
        evidence: `${m.map}'te ${m.matches} maçta WR ${pct(m.winRate)}. Premier'da harita seçimi kısıtlı; bu harita geldiğinde maç öncesi kaybediyorsunuz.`,
        action: `Karar verin: (a) ${m.map}'i ciddi çalışıp 2 haftalık odak haritası yapın (comp'u sıfırdan değerlendirin), veya (b) veto/harita tercihinde konumlandırıp scrimlerde de düşürün. Ortada kalmak en pahalısı.`,
      });
    }
    if (
      m.topSiteShare !== null && m.topSite !== null &&
      m.topSiteShare >= BENCHMARKS.predictability &&
      Object.values(m.siteHits).reduce((a, b) => a + b, 0) >= 10
    ) {
      const gap = m.topSiteShare - BENCHMARKS.predictability;
      push(out, {
        id: `map-pred-${m.map}`, scope: "team", category: "Tahmin edilebilirlik",
        severity: sevByGap(gap + 0.05),
        den: Object.values(m.siteHits).reduce((a, b) => a + b, 0), gap,
        title: `${m.map}'te fazla tahmin edilebilirsiniz`,
        evidence: `Saldırıların ${pct(m.topSiteShare)}'i ${m.topSite} site'a (dağılım: ${Object.entries(m.siteHits).map(([s, n]) => `${s}:${n}`).join(", ")}). İyi bir rakip sizi ilk yarıdan itibaren stack'ler.`,
        action: `${m.map} için zayıf site'a en az 2 hazır execute ekleyin ve ilk 6 saldırı roundunda bilinçli dağılım uygulayın (örn. 2-2-2 site rotasyonu). Fake/split kurguları ile ${m.topSite} baskınlığını silaha çevirin — rakip stack'lediğinde diğer site bedava.`,
      });
    }
  }

  return out.sort((a, b) => b.score - a.score);
}

export function diagnosePlayers(pms: PlayerMetrics[]): Finding[] {
  const out: Finding[] = [];

  for (const pm of pms) {
    if (pm.games === 0) continue;
    const p = pm.player;
    const exp = ROLE_EXPECTATIONS[p.role];
    const base = { scope: "player" as const, playerId: p.id, playerName: p.name };

    // Rol bazlı FD toleransı — duelist'in FD'si tolere edilir, sentinel'inki edilmez
    if (pm.fdPerRound.value !== null && pm.fdPerRound.den >= 40) {
      const gap = pm.fdPerRound.value - exp.fdPerRoundMax;
      if (gap > 0) {
        push(out, {
          ...base,
          id: `p-fd-${p.id}`, category: "İlk ölüm",
          severity: sevByGap(gap * 2), den: pm.fdPerRound.den, gap: gap * 2,
          title: `${p.name}: rolüne göre çok erken ölüyor`,
          evidence: `Round başına ilk ölüm ${num(pm.fdPerRound.value, 3)} (${pm.fdPerRound.num} FD / ${pm.fdPerRound.den} round); ${exp.label} için tolerans ≤${exp.fdPerRoundMax}. ${p.role !== "duelist" ? "Bu rolde ilk temas senin işin değil." : ""}`,
          action: p.role === "duelist"
            ? "Entry'ler utility'siz mi (VOD kontrol)? Kuru entry yasağı + flash koordinasyonu çalışın. FK/FD oranı 1'in altındaysa duello noktalarını değiştirin."
            : "Round başlangıç pozisyonunu geri çek: ilk 20 saniyede duello alma. Utility at, bilgi ver, duelist'in arkasından oyna. Scrimde 'ilk 20 sn ölüm = ceza' kuralı koyun.",
        });
      }
    }

    if (p.role === "duelist" && pm.fkPerRound.value !== null && pm.fkPerRound.den >= 40) {
      if (pm.fkPerRound.value < BENCHMARKS.duelistFkMin) {
        const gap = BENCHMARKS.duelistFkMin - pm.fkPerRound.value;
        push(out, {
          ...base,
          id: `p-entry-${p.id}`, category: "Entry",
          severity: sevByGap(gap * 3), den: pm.fkPerRound.den, gap: gap * 3,
          title: `${p.name}: duelist ama alan açmıyor`,
          evidence: `Round başına FK ${num(pm.fkPerRound.value, 3)} (${pm.fkPerRound.num}/${pm.fkPerRound.den}); duelist beklentisi ≥${BENCHMARKS.duelistFkMin}. Takım alan açıcısız oynuyor demektir.`,
          action: "Duello almıyorsa neden? (a) utility desteği gelmiyor → initiator senkronu çalışın, (b) pasif oynuyor → rol değişimi konuşun (initiator/sentinel'e kaydırıp agresif bir oyuncuya duelist verin). Aim sorunu değilse bu bir dizilim kararı.",
        });
      }
      const { fk, fd } = pm.fkfd;
      if (fk + fd >= 20 && fd > 0 && fk / fd < 0.9) {
        const gap = 0.9 - fk / fd;
        push(out, {
          ...base,
          id: `p-fkfd-${p.id}`, category: "Açılış duellosu",
          severity: sevByGap(gap * 0.4), den: fk + fd, gap: gap * 0.4,
          title: `${p.name}: açılış duellolarında altta`,
          evidence: `FK:FD = ${fk}:${fd} (oran ${num(fk / fd, 2)}); duelist için ≥0.9 hedeflenir. Aldığı duelloların çoğunu kaybediyor.`,
          action: "Duello noktalarını VOD'dan çıkarın: aynı açıdan mı peek atıyor (rakip pre-aim)? Peek çeşitliliği (jiggle→wide→shoulder) + flash arkası timing çalışın. DM değil, VCT tarzı 'ilk duello' custom driller.",
        });
      }
    }

    if (pm.kast.value !== null && pm.kast.matches >= 3 && pm.kast.value < BENCHMARKS.kastMin) {
      const gap = (BENCHMARKS.kastMin - pm.kast.value) / 100;
      push(out, {
        ...base,
        id: `p-kast-${p.id}`, category: "Round katkısı",
        severity: sevByGap(gap * 1.5), den: pm.kast.den, gap: gap * 1.5,
        title: `${p.name}: roundların çoğunda izi yok`,
        evidence: `KAST ${num(pm.kast.value, 0)}% (eşik ${BENCHMARKS.kastMin}%). Kill, asist, hayatta kalma veya takas — roundların üçte birinden fazlasında hiçbiri yok.`,
        action: "Pozisyonlanma sorunu: aksiyonun olduğu yerden çok uzakta ya da çok erken ölüyor. VOD'da 'katkısız roundları' işaretleyin: nerdeydi, ne yapıyordu? Rol içi görev tanımını netleştirin (her roundda tek somut görev).",
      });
    }

    if (
      pm.tradedDeathPct.value !== null && pm.tradedDeathPct.den >= 25 &&
      pm.tradedDeathPct.value < BENCHMARKS.tradedDeathMin
    ) {
      const gap = BENCHMARKS.tradedDeathMin - pm.tradedDeathPct.value;
      push(out, {
        ...base,
        id: `p-trade-${p.id}`, category: "Takas edilebilirlik",
        severity: sevByGap(gap), den: pm.tradedDeathPct.den, gap,
        title: `${p.name}: ölümleri bedavaya gidiyor`,
        evidence: `Ölümlerinin yalnızca ${pct(pm.tradedDeathPct.value)}'i takas ediliyor (${pm.tradedDeathPct.num}/${pm.tradedDeathPct.den}); hedef ≥${pct(BENCHMARKS.tradedDeathMin)}. Takım arkadaşlarından kopuk pozisyonlarda ölüyor.`,
        action: "Solo oynamayı bırak: her pozisyonun bir takas partneri olmalı. Haritada 'yalnız tutulan' bölgelerini belirleyin ve ya partner ekleyin ya pozisyonu terk edin.",
      });
    }

    // Mekanik ↔ bilgi ayrışması: hangisi darboğaz?
    if (pm.mechanics !== null && pm.gameSense !== null && pm.games >= 3) {
      const diff = pm.mechanics - pm.gameSense;
      if (diff >= 25) {
        push(out, {
          ...base,
          id: `p-sense-${p.id}`, category: "Mekanik vs Bilgi",
          severity: 2, den: pm.roundsPlayed, gap: diff / 100,
          title: `${p.name}: eller iyi, kararlar değil`,
          evidence: `Mekanik skoru ${num(pm.mechanics, 0)} / Oyun bilgisi ${num(pm.gameSense, 0)}. HS%/ADR üst düzey ama KAST-FD-takas profili zayıf: sorun aim değil, pozisyon ve karar.`,
          action: "Aim antrenmanını AZALT, VOD çalışmasını artır: her maçtan kendi ölümlerinin 5'ini izleyip 'bu ölüm gerekli miydi?' sorusuna cevap yazsın. Pro POV izleme (aynı rol/agent) haftada 2 saat.",
        });
      } else if (diff <= -25) {
        push(out, {
          ...base,
          id: `p-mech-${p.id}`, category: "Mekanik vs Bilgi",
          severity: 2, den: pm.roundsPlayed, gap: -diff / 100,
          title: `${p.name}: kafa doğru yerde, eller geride`,
          evidence: `Oyun bilgisi ${num(pm.gameSense, 0)} / Mekanik ${num(pm.mechanics, 0)}. Pozisyon ve timing iyi ama duelloları mekanik olarak kaybediyor (HS%/ADR düşük).`,
          action: "Bu oyuncuda kazanç en hızlı aim'den gelir: günlük 30-40 dk yapılandırılmış aim rutini (VDIM benzeri: mikro düzeltme + tracking + entry TDM). 2 hafta sonra HS% trendini tekrar ölçün.",
        });
      }
    }
  }

  return out.sort((a, b) => b.score - a.score);
}

export function topFindings(team: Finding[], players: Finding[], n = 4): Finding[] {
  // Takım bulguları hafif öncelikli; oyuncu başına en fazla 1 bulgu ile çeşitlilik korunur
  const merged = [...team.map((f) => ({ ...f, score: f.score * 1.1 })), ...players]
    .sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const f of merged) {
    const key = f.scope === "player" ? `p:${f.playerId}` : `t:${f.category}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
    if (out.length >= n) break;
  }
  return out;
}
