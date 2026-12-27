import { Bomb } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Tip } from "@/components/ui/tip";
import { BUY_LABEL, SIDE_LABEL, WIN_METHOD_LABEL } from "@/lib/domain/labels";
import type { RoundRecord } from "@/lib/domain/types";

const PARTS = [
  { title: "İlk yarı", from: 1, to: 12 },
  { title: "İkinci yarı", from: 13, to: 24 },
  { title: "Uzatma", from: 25, to: Infinity },
];

/** Maçın akışı: her kutu bir round. Dolu üst sıra kazanılan, alt sıra kaybedilen. */
export function RoundStrip({ rounds, nameOf }: { rounds: readonly RoundRecord[]; nameOf: (id: string) => string }) {
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-6">
      {PARTS.map((part) => {
        const list = rounds.filter((r) => r.number >= part.from && r.number <= part.to);
        if (list.length === 0) return null;
        const won = list.filter((r) => r.won).length;
        const side = list.every((r) => r.side === list[0].side) ? list[0].side : undefined;
        return (
          <div key={part.title}>
            <h3 className="mb-2 text-[0.9375rem] font-semibold">
              {part.title}
              <span className="ml-2 font-normal text-ink-2 tabular-nums">
                {side && `${SIDE_LABEL[side]}, `}
                {won}-{list.length - won}
              </span>
            </h3>
            <ol className="flex flex-wrap gap-1">
              {list.map((r) => (
                <li key={r.number}>
                  <Tip content={<RoundDetail round={r} nameOf={nameOf} />}>
                    <span
                      className={cn(
                        "flex h-14 w-8 flex-col items-center justify-between rounded-md py-1.5 text-sm font-semibold tabular-nums",
                        r.won ? "bg-good-soft text-good" : "bg-bad-soft text-bad"
                      )}
                    >
                      {r.number}
                      {r.plantedBy ? (
                        <Bomb aria-hidden className="size-4" />
                      ) : (
                        <span aria-hidden className="text-xs">
                          {r.won ? "G" : "M"}
                        </span>
                      )}
                      <span className="sr-only">{r.won ? "kazanıldı" : "kaybedildi"}</span>
                    </span>
                  </Tip>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}

function RoundDetail({ round: r, nameOf }: { round: RoundRecord; nameOf: (id: string) => string }) {
  const lines = [
    `${r.number}. round, ${r.won ? "kazanıldı" : "kaybedildi"}${r.winMethod ? ` (${WIN_METHOD_LABEL[r.winMethod].toLocaleLowerCase("tr")})` : ""}`,
    r.side && SIDE_LABEL[r.side],
    r.ourBuy && `Alım: ${BUY_LABEL[r.ourBuy]}${r.theirBuy ? `, rakip ${BUY_LABEL[r.theirBuy].toLocaleLowerCase("tr")}` : ""}`,
    r.plantedBy && `Spike: ${r.plantedBy === "us" ? "biz" : "rakip"}${r.site ? `, ${r.site}` : ""}`,
    r.firstKillByUs === true && `İlk kill: ${r.firstKillPlayerId ? nameOf(r.firstKillPlayerId) : "biz"}`,
    r.firstKillByUs === false && `İlk ölen: ${r.firstDeathPlayerId ? nameOf(r.firstDeathPlayerId) : "biz"}`,
  ].filter(Boolean);
  return (
    <span className="block">
      {lines.map((l, i) => (
        <span key={i} className={cn("block", i === 0 && "font-semibold")}>
          {l}
        </span>
      ))}
    </span>
  );
}
