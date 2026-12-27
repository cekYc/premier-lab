import { RateBar, RateLegend, type Standing } from "@/components/charts/rate-bar";
import { Panel } from "@/components/ui/layout";
import type { RateKey } from "@/lib/analysis/benchmarks";
import { strongSignals, weakSignals, type Signal } from "@/lib/analysis/signals";
import type { TeamMetrics } from "@/lib/analysis/team-metrics";

const GROUPS: { title: string; keys: RateKey[] }[] = [
  { title: "Taraflar", keys: ["round", "attack", "defense"] },
  { title: "Spike", keys: ["postPlant", "retake"] },
  { title: "Ekonomi", keys: ["pistol", "afterPistol", "evenBuy", "full", "antiEco", "force", "eco"] },
  { title: "Çatışma", keys: ["openingRate", "openingWon", "openingLost", "trade"] },
];

/** Bütün takım oranları dört grupta. Hiç verisi olmayan ekonomi satırları gizlenir. */
export function RatePanels({ metrics }: { metrics: TeamMetrics }) {
  // Erken işaretler renklendirilmez; renk kanıtlanmış farka ayrılmıştır
  const keys = (signals: Signal[]): Set<RateKey> =>
    new Set(signals.filter((s) => s.certainty !== "düşük").map((s) => s.key));
  const weak = keys(weakSignals(metrics));
  const strong = keys(strongSignals(metrics));
  const standing = (k: RateKey): Standing => (weak.has(k) ? "weak" : strong.has(k) ? "strong" : null);
  const visible = (k: RateKey) =>
    k === "full" ? metrics.rates.evenBuy.den === 0 && metrics.rates.full.den > 0 : true;
  const left = GROUPS.slice(0, 2);
  const right = GROUPS.slice(2);
  const column = (groups: typeof GROUPS) => (
    <div className="space-y-4">
      {groups.map((g) => (
        <Panel key={g.title}>
          <h3 className="mb-1.5 text-base">{g.title}</h3>
          {g.keys.filter(visible).map((k) => (
            <RateBar key={k} rateKey={k} rate={metrics.rates[k]} standing={standing(k)} />
          ))}
        </Panel>
      ))}
    </div>
  );
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {column([left[0], right[1]])}
        {column([left[1], right[0]])}
      </div>
      <div className="mt-4">
        <RateLegend />
      </div>
    </>
  );
}
