import Link from "next/link";
import { Tip } from "@/components/ui/tip";
import { cn } from "@/components/ui/cn";
import { signed } from "@/lib/analysis/format";
import type { FormPoint } from "@/lib/analysis/team-metrics";
import { RESULT_LABEL } from "@/lib/domain/labels";
import { formatShortDate } from "@/lib/domain/time";

const HALF_HEIGHT = 76;
/** Sütunun ucundaki sayıya ayrılan yer. */
const LABEL_HEIGHT = 26;
const MAX_POINTS = 10;

/** Maç başına round farkı: çizginin üstü galibiyet, altı mağlubiyet. */
export function FormChart({ form }: { form: readonly FormPoint[] }) {
  const points = form.slice(-MAX_POINTS);
  const peak = Math.max(...points.map((p) => Math.abs(p.won - p.lost)), 4);
  return (
    <ol className="flex items-stretch" aria-label="Eskiden yeniye maçlar">
      {points.map((p) => {
        const diff = p.won - p.lost;
        const height = Math.max(3, (Math.abs(diff) / peak) * HALF_HEIGHT);
        const summary = `${p.map}, ${p.opponent}: ${p.won}-${p.lost} (${RESULT_LABEL[p.result].toLocaleLowerCase("tr")}), ${formatShortDate(p.date)}`;
        return (
          <li key={p.id} className="min-w-0 flex-1">
            <Tip content={summary} focusable={false} className="w-full align-top">
              <Link href={`/matches/${encodeURIComponent(p.id)}`} aria-label={summary} className="group block w-full">
                <span className="flex flex-col justify-end" style={{ height: HALF_HEIGHT + LABEL_HEIGHT }}>
                  {diff > 0 && <Column diff={diff} height={height} up />}
                </span>
                <span aria-hidden className="block h-px bg-line-strong" />
                <span className="flex flex-col" style={{ height: HALF_HEIGHT + LABEL_HEIGHT }}>
                  {diff <= 0 && <Column diff={diff} height={height} />}
                </span>
                <span className="block truncate text-center text-xs text-ink-2 max-sm:hidden">{p.map}</span>
              </Link>
            </Tip>
          </li>
        );
      })}
    </ol>
  );
}

function Column({ diff, height, up = false }: { diff: number; height: number; up?: boolean }) {
  const value = <span className="block text-center text-xs leading-5 text-ink-2 tabular-nums">{signed(diff)}</span>;
  return (
    <>
      {up && value}
      <span
        className={cn(
          "mx-auto block w-3/5 max-w-6 group-hover:opacity-80",
          up ? "rounded-t bg-good-fill" : diff === 0 ? "bg-ink-3" : "rounded-b bg-bad-fill"
        )}
        style={{ height }}
      />
      {!up && value}
    </>
  );
}
