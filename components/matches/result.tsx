import { cn } from "@/components/ui/cn";
import { RESULT_LABEL } from "@/lib/domain/labels";
import type { Match } from "@/lib/domain/types";

const LETTER = { win: "G", loss: "M", draw: "B" } as const;

/** Harf + skor: sonuç yalnızca renge bırakılmaz. */
export function Result({ match, large = false }: { match: Pick<Match, "result" | "roundsWon" | "roundsLost">; large?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 tabular-nums">
      <span
        title={RESULT_LABEL[match.result]}
        className={cn(
          "inline-flex items-center justify-center rounded-md font-bold",
          large ? "size-9 text-lg" : "size-6 text-sm",
          match.result === "win" && "bg-good-soft text-good",
          match.result === "loss" && "bg-bad-soft text-bad",
          match.result === "draw" && "bg-sunken text-ink-2"
        )}
      >
        <span aria-hidden>{LETTER[match.result]}</span>
        <span className="sr-only">{RESULT_LABEL[match.result]}</span>
      </span>
      <span className={cn("font-semibold", large && "text-3xl font-bold wide")}>
        {match.roundsWon}-{match.roundsLost}
      </span>
    </span>
  );
}
