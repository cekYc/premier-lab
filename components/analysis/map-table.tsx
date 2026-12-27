import { SiteSplit } from "@/components/charts/site-split";
import { TableFrame, tableClass as t } from "@/components/ui/layout";
import { Term } from "@/components/ui/tip";
import { MIN_SITE_SAMPLE } from "@/lib/analysis/findings";
import { pct } from "@/lib/analysis/format";
import type { MapMetrics } from "@/lib/analysis/team-metrics";
import type { Rate } from "@/lib/analysis/stats";

const Share = ({ rate }: { rate: Rate }) => (
  <>
    {pct(rate.value)}
    {rate.den > 0 && (
      <span className="ml-1.5 text-sm text-ink-3">
        {rate.num}/{rate.den}
      </span>
    )}
  </>
);

export function MapTable({ maps }: { maps: readonly MapMetrics[] }) {
  return (
    <TableFrame label="Haritalar">
      <table className={t.table}>
        <thead className={t.head}>
          <tr>
            <th className={t.corner}>Harita</th>
            <th className={t.th}>
              <Term help="Galibiyet - mağlubiyet (varsa beraberlik).">
                G-M
              </Term>
            </th>
            <th className={t.th}>Round</th>
            <th className={t.th}>Saldırı</th>
            <th className={t.th}>Savunma</th>
            <th className={t.th}>
              <Term help="Saldırıda spike'ın kurulduğu bölgeler.">
                Spike bölgesi
              </Term>
            </th>
          </tr>
        </thead>
        <tbody>
          {maps.map((m) => (
            <tr key={m.map} className={t.row}>
              <th scope="row" className={`${t.rowHead} font-semibold`}>
                {m.map}
              </th>
              <td className={t.td}>
                {m.wins}-{m.losses}
                {m.draws > 0 && `-${m.draws}`}
              </td>
              <td className={t.td}>
                <Share rate={m.round} />
              </td>
              <td className={t.td}>
                <Share rate={m.attack} />
              </td>
              <td className={t.td}>
                <Share rate={m.defense} />
              </td>
              <td className={t.td}>
                {m.sites && m.sites.total >= MIN_SITE_SAMPLE ? (
                  <SiteSplit spread={m.sites} />
                ) : (
                  <span className="text-sm text-ink-3">veri az</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableFrame>
  );
}
