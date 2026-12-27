import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { TEAM_BENCHMARKS } from "@/lib/analysis/benchmarks";
import { pct, signed } from "@/lib/analysis/format";
import type { Trend } from "@/lib/analysis/team-metrics";
import { cn } from "@/components/ui/cn";

/** Renk ve ok yalnızca olağan dalgalanmayı aşan değişimde kullanılır. */
export function TrendList({ trend }: { trend: Trend }) {
  return (
    <dl className="divide-y divide-line">
      {trend.rows.map(({ key, recent, previous, real }) => {
        const delta = Math.round(recent.value! * 100) - Math.round(previous.value! * 100);
        const up = delta > 0;
        const Icon = !real ? ArrowRight : up ? ArrowUp : ArrowDown;
        return (
          <div key={key} className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-[0.9375rem]">{TEAM_BENCHMARKS[key].label}</dt>
            <dd className="flex items-center gap-3 tabular-nums">
              <span className="text-sm text-ink-3">
                {pct(previous.value)} → <span className="text-base font-semibold text-ink">{pct(recent.value)}</span>
              </span>
              <span
                className={cn(
                  "inline-flex w-16 items-center justify-end gap-1 text-sm font-medium",
                  !real ? "text-ink-3" : up ? "text-good" : "text-bad"
                )}
              >
                <Icon aria-hidden className="size-4" />
                {signed(delta)}
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
