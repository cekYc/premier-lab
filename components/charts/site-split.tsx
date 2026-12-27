import { Tip } from "@/components/ui/tip";
import { cn } from "@/components/ui/cn";
import { pct } from "@/lib/analysis/format";
import type { SiteSpread } from "@/lib/analysis/team-metrics";

const SHADE = ["bg-ink-2 text-bg", "bg-ink-3 text-bg", "bg-line-strong text-ink"];

/** Spike'ın saldırıda bölgelere dağılımı. */
export function SiteSplit({ spread }: { spread: SiteSpread }) {
  const text = spread.counts.map((c) => `${c.site}: ${c.count} (${pct(c.count / spread.total)})`).join(", ");
  return (
    <Tip content={text} className="w-40">
      <span className="sr-only">{text}</span>
      <span aria-hidden className="flex h-6 w-full gap-0.5">
        {spread.counts.map((c, i) => (
          <span
            key={c.site}
            className={cn("flex items-center overflow-hidden rounded px-1.5 text-xs font-semibold", SHADE[Math.min(i, 2)])}
            style={{ flexGrow: c.count, flexBasis: 0 }}
          >
            {c.count / spread.total >= 0.14 && c.site}
          </span>
        ))}
      </span>
    </Tip>
  );
}
