import { DASH, num } from "@/lib/analysis/format";

/** 0-100 puan. Ortalama bir oyuncu 50 civarındadır; orta çizgi bunu gösterir. */
export function Meter({ value, label }: { value: number | null; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value === null ? undefined : Math.round(value)}
        aria-valuetext={value === null ? "veri yok" : undefined}
        className="relative h-2.5 min-w-16 flex-1 rounded-r bg-sunken"
      >
        {value !== null && <div className="h-full rounded-r bg-ink-2" style={{ width: `${value}%` }} />}
        <div aria-hidden className="absolute -inset-y-1 left-1/2 w-0.5 -translate-x-1/2 bg-line-strong" />
      </div>
      <span className="w-7 text-right font-semibold tabular-nums">{value === null ? DASH : num(value)}</span>
    </div>
  );
}
