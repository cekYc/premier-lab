import { Term } from "@/components/ui/tip";
import { cn } from "@/components/ui/cn";
import { TEAM_BENCHMARKS, type RateKey } from "@/lib/analysis/benchmarks";
import { num, pct } from "@/lib/analysis/format";
import type { Rate } from "@/lib/analysis/stats";

export type Standing = "weak" | "strong" | null;

/**
 * Bir oran: dolu çubuk değer, dikey çizgi ortalama. Renk yalnızca fark
 * istatistiksel olarak belirginse kullanılır.
 */
export function RateBar({ rateKey, rate, standing }: { rateKey: RateKey; rate: Rate; standing: Standing }) {
  const { label, help, typical } = TEAM_BENCHMARKS[rateKey];
  const known = rate.value !== null;
  return (
    <div className="py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[0.9375rem]">
          <Term help={help}>
            {label}
          </Term>
          {standing && (
            <span className={cn("ml-2 text-sm font-medium", standing === "weak" ? "text-bad" : "text-good")}>
              {standing === "weak" ? "zayıf" : "güçlü"}
            </span>
          )}
        </span>
        <span className="tabular-nums">
          {known ? (
            <>
              <span className="mr-2 text-sm text-ink-3">
                {rate.num}/{rate.den}
              </span>
              <span className="font-semibold">{pct(rate.value)}</span>
            </>
          ) : (
            <span className="text-sm text-ink-3">veri yok</span>
          )}
        </span>
      </div>
      <div className="relative mt-1.5 h-2.5 rounded-r bg-sunken" aria-hidden>
        {known && (
          <div
            className={cn(
              "h-full rounded-r",
              standing === "weak" ? "bg-bad-fill" : standing === "strong" ? "bg-good-fill" : "bg-ink-3"
            )}
            style={{ width: `${rate.value! * 100}%` }}
          />
        )}
        <div className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${typical * 100}%` }} />
      </div>
      <span className="sr-only">Ortalama {num(typical * 100)}</span>
    </div>
  );
}

export function RateLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink-2">
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="h-4 w-0.5 bg-ink" /> ortalama takım
      </span>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="h-2.5 w-5 rounded-r bg-bad-fill" /> belirgin zayıf
      </span>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="h-2.5 w-5 rounded-r bg-good-fill" /> belirgin güçlü
      </span>
    </p>
  );
}
