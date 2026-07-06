import { Finding } from "@/lib/analysis/weaknesses";
import Link from "next/link";

const SEV = {
  3: { label: "KRİTİK", cls: "border-accent text-accent", bar: "border-l-accent" },
  2: { label: "ÖNEMLİ", cls: "border-warn text-warn", bar: "border-l-warn" },
  1: { label: "İZLE", cls: "border-muted text-muted", bar: "border-l-muted" },
} as const;

export default function FindingCard({ f, rank }: { f: Finding; rank?: number }) {
  const sev = SEV[f.severity];
  return (
    <div className={`rounded-lg border border-line ${sev.bar} border-l-4 bg-card p-4`}>
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        {rank !== undefined && (
          <span className="font-mono font-bold text-muted">#{rank}</span>
        )}
        <span className={`rounded border px-1.5 py-0.5 font-mono font-bold ${sev.cls}`}>
          {sev.label}
        </span>
        <span className="rounded bg-surface px-1.5 py-0.5 text-muted">{f.category}</span>
        {f.playerId && (
          <Link
            href={`/players/${f.playerId}`}
            className="rounded bg-surface px-1.5 py-0.5 text-muted underline-offset-2 hover:underline"
          >
            {f.playerName}
          </Link>
        )}
        <span className="ml-auto text-muted">güven: {f.confidence}</span>
      </div>
      <h3 className="mt-2 font-semibold leading-snug">{f.title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.evidence}</p>
      <div className="mt-3 rounded-md bg-surface p-3 text-sm leading-relaxed">
        <span className="mr-1 font-mono text-[11px] font-bold tracking-wider text-ok">
          NE YAPMALI →
        </span>
        {f.action}
      </div>
    </div>
  );
}
