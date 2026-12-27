import type { Metadata } from "next";
import { PageHeader, Section, TableFrame, tableClass as t } from "@/components/ui/layout";
import { ROLE_TYPICAL, TEAM_BENCHMARKS } from "@/lib/analysis/benchmarks";
import { pct } from "@/lib/analysis/format";
import { MIN_SAMPLE } from "@/lib/analysis/signals";
import { TRADE_WINDOW_MS } from "@/lib/analysis/timeline";
import { ROLE_LABEL } from "@/lib/domain/labels";
import { ROLES } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Rehber" };

const WEEK = [
  { title: "Maçtan sonra", text: "Özet sayfasındaki “Maçları güncelle” düğmesine basın ya da maçı elle ekleyin." },
  { title: "Antrenmandan önce", text: "“Bu haftanın odağı” listesindeki ilk maddeyi seçin. Aynı anda üç şey çalışmayın." },
  { title: "VOD izlerken", text: "Maç sayfasında anları etiketleyin. Sonra tek bir etiketi süzüp arka arkaya izleyin." },
  { title: "Playoff'tan önce", text: "Rakibi Rakipler sayfasına ekleyin; oyun planına ve harita yasaklama sırasına bakın." },
];

const PLAYER_TERMS = [
  ["ACS", "Average Combat Score. Hasar, kill ve asistin round başına toplam puanı. Ortalaması 200-215."],
  ["ADR", "Round başına rakibe verilen hasar. Ortalaması 140 civarı."],
  ["HS", "İsabetli atışların kafaya gelen kısmı. Seviyeyle birlikte artar: Silver'da %18, Diamond'da %25 civarı."],
  ["KAST", "Kill, asist, hayatta kalma ya da takastan en az birinin olduğu roundlar. Ortalaması %71."],
  ["İlk kill / ilk ölüm", "Roundun ilk düellosunu kazanan ve kaybeden. Kendi kendine ya da takım arkadaşına ölüm sayılmaz."],
  ["Takas", `Ölen oyuncunun katili ${TRADE_WINDOW_MS / 1000} saniye içinde takımınızca öldürüldüyse ölüm takas edilmiştir.`],
  ["Clutch (1vX)", "Takımda tek kaldığı ve en az bir rakibin yaşadığı roundlar. “Beklenen”, ortalama bir oyuncunun aynı durumlarda kazanacağı sayıdır; 1v1 %60, 1v3 %6 kazanılır."],
] as const;

export default function GuidePage() {
  return (
    <>
      <PageHeader title="Rehber" description="Uygulama nasıl kullanılır, sayılar ne anlama gelir ve öneriler nereden çıkar." />

      <h2 className="text-xl">Haftalık kullanım</h2>
      <dl className="mt-4 grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {WEEK.map((w) => (
          <div key={w.title}>
            <dt className="font-semibold">{w.title}</dt>
            <dd className="mt-1 text-ink-2">{w.text}</dd>
          </div>
        ))}
      </dl>

      <Section title="Bulgular nasıl seçilir">
        <div className="max-w-[68ch] space-y-3 text-ink-2">
          <p>
            Bir oranın ortalamanın altında olması tek başına yetmez. 16 pistolün 7&apos;sini kazanmak şansla da olur. Bu yüzden
            en az {MIN_SAMPLE} örnek aranır ve gerçek oranınızın ortalamanın altında olma olasılığı hesaplanır.
          </p>
          <p>
            Bir raporda onlarca oran aynı anda denetlenir; hepsi için ayrı ayrı %95 emin olmak, ortalama bir takıma bile
            şans eseri zayıflıklar yazardı. Bu yüzden eşik, denetim sayısına göre sıkılaştırılır (Benjamini-Hochberg
            yöntemi).
          </p>
          <p>
            &ldquo;Erken işaret&rdquo; yazan bulgular şans da olabilir. Az maça dayanan bir bulgu hiçbir zaman yüksek
            kesinlik almaz.
          </p>
          <p>
            Sıralama, sorunun size maç başına kaç round kaybettirdiğine göredir. Bu bir tahmindir: az veriniz varsa sayı
            ortalamaya doğru çekilir.
          </p>
        </div>
      </Section>

      <Section
        title="Takım oranları"
        description="Ortalamalar, açık bir veri kümesindeki 4.800 dereceli maçın yaklaşık 100.000 roundundan ölçüldü ve profesyonel maçlarla karşılaştırıldı. Premier'a özel açık veri olmadığı için en yakın örnek budur."
      >
        <TableFrame label="Takım oranları">
          <table className={t.table}>
            <thead className={t.head}>
              <tr>
                <th className={t.corner}>Oran</th>
                <th className={t.th}>Ortalama</th>
                <th className={t.th}>Ne ölçer</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(TEAM_BENCHMARKS).map(([key, b]) => (
                <tr key={key} className={t.row}>
                  <th scope="row" className={`${t.rowHead} align-top font-semibold`}>
                    {b.label}
                  </th>
                  <td className={`${t.td} align-top`}>{pct(b.typical)}</td>
                  <td className="min-w-72 px-4 py-3 text-ink-2">{b.help}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      </Section>

      <Section title="Oyuncu istatistikleri">
        <dl className="max-w-[72ch] divide-y divide-line">
          {PLAYER_TERMS.map(([term, text]) => (
            <div key={term} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[10rem_1fr]">
              <dt className="font-semibold">{term}</dt>
              <dd className="text-ink-2">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 max-w-[68ch] text-ink-2">
          Rollerin ilk kill ve ilk ölüm ortalamaları farklıdır; her oyuncu kendi rolüyle karşılaştırılır:{" "}
          {ROLES.map((r) => `${ROLE_LABEL[r]} ${pct(ROLE_TYPICAL[r].firstKill)} / ${pct(ROLE_TYPICAL[r].firstDeath)}`).join(", ")}.
        </p>
      </Section>

      <Section title="Sınırları">
        <ul className="max-w-[68ch] list-disc space-y-2 pl-5 text-ink-2">
          <li>
            Az maçta yalnızca büyük sorunlar kanıtlanabilir. Bulgu çıkmaması, sorun olmadığı anlamına gelmez. Tek bir
            haritanın zayıf tarafı için genelde o haritada 3-4 maç gerekir.
          </li>
          <li>Spike bölgesi yalnızca spike kurulan roundlardan bilinir; yarım kalan hücumlar görünmez.</li>
          <li>Premier uzatmasında tarafı takımlar seçer. Uzatmada hiç spike kurulmadıysa taraf bilinmez ve sayılmaz.</li>
          <li>Teslim olunan maçta oynanmayan roundlar hesaba katılmaz.</li>
          <li>Rol uyumu bir tahmindir; oyuncunun o rolü iyi oynayacağının kanıtı değildir.</li>
        </ul>
      </Section>

      <Section id="hakkinda" title="Hakkında">
        <div className="max-w-[72ch] space-y-3 text-[0.9375rem] text-ink-2">
          <p>
            Maç verisi{" "}
            <a href="https://github.com/Henrik-3/unofficial-valorant-api" target="_blank" rel="noreferrer" className="font-medium text-ink underline underline-offset-2">
              HenrikDev&apos;in resmi olmayan API&apos;sinden
            </a>{" "}
            gelir. Bir oyuncunun verisini incelemeden önce iznini alın.
          </p>
          <p lang="en">
            Premier Lab isn&apos;t endorsed by Riot Games and doesn&apos;t reflect the views or opinions of Riot Games or anyone
            officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are
            trademarks or registered trademarks of Riot Games, Inc.
          </p>
          <p lang="en">
            Premier Lab was created under Riot Games&apos; &ldquo;Legal Jibber Jabber&rdquo; policy using assets owned by Riot
            Games. Riot Games does not endorse or sponsor this project.
          </p>
        </div>
      </Section>
    </>
  );
}
