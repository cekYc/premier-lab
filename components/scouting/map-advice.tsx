import { Ban, Check, Minus } from "lucide-react";
import { Panel } from "@/components/ui/layout";
import { CertaintyLabel } from "@/components/analysis/finding";
import { pct } from "@/lib/analysis/format";
import type { MapAdvice, Verdict } from "@/lib/analysis/scouting";
import type { MapMetrics } from "@/lib/analysis/team-metrics";
import { cn } from "@/components/ui/cn";

const share = (m: MapMetrics | null) => (m ? pct(m.round.value) : "yok");

const GROUPS: { verdict: Verdict; title: string; empty: string; icon: typeof Ban; look: string }[] = [
  { verdict: "ban", title: "Önce bunları yasaklayın", empty: "Rakibin belirgin üstün olduğu harita yok.", icon: Ban, look: "bg-bad-soft text-bad" },
  { verdict: "keep", title: "Bunlar kalsın", empty: "Sizin belirgin üstün olduğunuz harita yok.", icon: Check, look: "bg-good-soft text-good" },
  { verdict: "neutral", title: "Belirsiz", empty: "", icon: Minus, look: "bg-sunken text-ink-2" },
];

export function MapAdviceBoard({ advice }: { advice: readonly MapAdvice[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {GROUPS.map(({ verdict, title, empty, icon: Icon, look }) => {
        const rows = advice.filter((a) => a.verdict === verdict);
        if (rows.length === 0 && !empty) return null;
        return (
          <Panel key={verdict}>
            <h3 className="flex items-center gap-2.5 text-base">
              <span className={cn("flex size-7 items-center justify-center rounded-md", look)}>
                <Icon aria-hidden className="size-4" />
              </span>
              {title}
            </h3>
            {rows.length === 0 && <p className="mt-3 text-[0.9375rem] text-ink-2">{empty}</p>}
            <ol className="mt-3 space-y-3">
              {rows.map((a) => (
                <li key={a.map}>
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{a.map}</span>
                    <span className="text-sm text-ink-2 tabular-nums">
                      siz {share(a.ours)}, onlar {share(a.theirs)}
                    </span>
                  </p>
                  {a.certainty && (
                    <p className="text-sm text-ink-2">
                      {a.reason} <CertaintyLabel certainty={a.certainty} />
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </Panel>
        );
      })}
    </div>
  );
}
