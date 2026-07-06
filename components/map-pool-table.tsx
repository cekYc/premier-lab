import { MapMetrics, pct } from "@/lib/analysis/metrics";

export default function MapPoolTable({ maps }: { maps: MapMetrics[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
          <tr>
            <th className="px-3 py-2">Harita</th>
            <th className="px-3 py-2">Maç</th>
            <th className="px-3 py-2">WR</th>
            <th className="px-3 py-2">Attack</th>
            <th className="px-3 py-2">Defense</th>
            <th className="px-3 py-2">Site dağılımı (attack)</th>
            <th className="px-3 py-2">Okunabilirlik</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {maps.map((m) => (
            <tr key={m.map} className="bg-card">
              <td className="px-3 py-2 font-semibold">{m.map}</td>
              <td className="px-3 py-2 font-mono">{m.wins}/{m.matches}</td>
              <td className={`px-3 py-2 font-mono ${m.winRate >= 0.5 ? "text-ok" : "text-accent"}`}>
                {pct(m.winRate)}
              </td>
              <td className="px-3 py-2 font-mono">{pct(m.attackWR.value)}</td>
              <td className="px-3 py-2 font-mono">{pct(m.defenseWR.value)}</td>
              <td className="px-3 py-2 font-mono text-xs">
                {Object.entries(m.siteHits).length > 0
                  ? Object.entries(m.siteHits)
                      .sort((a, b) => b[1] - a[1])
                      .map(([s, n]) => `${s}:${n}`)
                      .join("  ")
                  : "—"}
              </td>
              <td className="px-3 py-2">
                {m.topSiteShare !== null ? (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-xs ${
                      m.topSiteShare >= 0.62
                        ? "bg-accent/15 text-accent"
                        : m.topSiteShare >= 0.5
                          ? "bg-warn/15 text-warn"
                          : "bg-ok/15 text-ok"
                    }`}
                    title={`Saldırıların ${pct(m.topSiteShare)}'i ${m.topSite} site'a`}
                  >
                    {m.topSiteShare >= 0.62 ? "TAHMİN EDİLEBİLİR" : m.topSiteShare >= 0.5 ? "ORTA" : "DENGELİ"}
                  </span>
                ) : (
                  <span className="text-xs text-muted">veri az</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
