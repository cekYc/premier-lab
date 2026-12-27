import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Tip } from "@/components/ui/tip";
import type { Finding } from "@/lib/analysis/findings";
import { num } from "@/lib/analysis/format";
import type { Certainty } from "@/lib/analysis/certainty";

const CERTAINTY: Record<Certainty, { label: string; help: string }> = {
  yüksek: { label: "Kesinliği yüksek", help: "Bu farkı şansla açıklamak çok zor." },
  orta: { label: "Kesinliği orta", help: "Büyük olasılıkla gerçek; yeni maçlarla netleşir." },
  düşük: { label: "Erken işaret", help: "Şans da olabilir. Karar vermeden birkaç maç daha izleyin." },
};

export function CertaintyLabel({ certainty }: { certainty: Certainty }) {
  const { label, help } = CERTAINTY[certainty];
  return (
    <Tip content={help}>
      <span className="cursor-help underline decoration-line-strong decoration-dotted underline-offset-4">{label}</span>
    </Tip>
  );
}

function Impact({ finding, rival }: { finding: Finding; rival: boolean }) {
  if (finding.roundsPerMatch === null || finding.roundsPerMatch < 0.05) return null;
  return (
    <Tip
      content={
        rival
          ? "Rakibin bu zayıflık yüzünden maç başına kaybettiği tahmini round."
          : "Bu oran ortalamaya çıksa maç başına kazanacağınız tahmini round."
      }
    >
      <span className="cursor-help underline decoration-line-strong decoration-dotted underline-offset-4">
        maç başına ~{num(finding.roundsPerMatch, 1)} round
      </span>
    </Tip>
  );
}

function Evidence({ finding }: { finding: Finding }) {
  return (
    <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="text-3xl font-bold wide marked">{finding.value}</span>
      <span className="text-ink-2">
        {finding.target} <span className="text-ink-3">({finding.sample})</span>
      </span>
    </p>
  );
}

function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {steps.map((s) => (
        <li key={s} className="flex gap-2.5">
          <span aria-hidden className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-ink" />
          <span>{s}</span>
        </li>
      ))}
    </ul>
  );
}

function Topic({ finding }: { finding: Finding }) {
  return finding.playerId ? (
    <Link href={`/players/${finding.playerId}`} className="underline underline-offset-2 hover:text-ink">
      {finding.topic}
    </Link>
  ) : (
    <>{finding.topic}</>
  );
}

/** Haftanın odağı: tam açık, okunup uygulanacak kart. */
export function FocusCard({ finding, lead = false, rival = false }: { finding: Finding; lead?: boolean; rival?: boolean }) {
  return (
    <article className="flex flex-col rounded-xl border border-line bg-surface p-5 sm:p-6">
      <div className={lead ? "grid gap-x-10 gap-y-5 md:grid-cols-2" : "flex flex-1 flex-col gap-5"}>
        <div>
          <h3 className={lead ? "text-2xl" : "text-lg"}>{finding.title}</h3>
          <Evidence finding={finding} />
          <p className="mt-3 max-w-[60ch] text-[0.9375rem] text-ink-2">{finding.why}</p>
        </div>
        <div className="max-w-[60ch] text-[0.9375rem]">
          <h4 className="font-semibold">Ne yapmalı</h4>
          <Steps steps={finding.steps} />
        </div>
      </div>
      <p className="mt-5 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-sm text-ink-2">
        <CertaintyLabel certainty={finding.certainty} />
        <Impact finding={finding} rival={rival} />
      </p>
    </article>
  );
}

/** Kalan bulgular: tek satır, tıklayınca açılır. */
export function FindingList({ findings, rival = false }: { findings: readonly Finding[]; rival?: boolean }) {
  return (
    <div className="divide-y divide-line rounded-xl border border-line bg-surface">
      {findings.map((f) => (
        <details key={f.id} className="group">
          <summary className="flex min-h-14 items-center gap-4 px-5 py-3 hover:bg-sunken">
            <span className="min-w-0 flex-1 font-medium">{f.title}</span>
            <span className="text-right tabular-nums">
              <span className="font-semibold">{f.value}</span>
              <span className="ml-2.5 text-sm text-ink-2 max-sm:hidden">{f.target}</span>
            </span>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-2 transition-transform group-open:rotate-180" />
          </summary>
          <div className="px-5 pt-1 pb-5 text-[0.9375rem]">
            <p className="text-ink-2">
              {f.value}, {f.target} <span className="text-ink-3">({f.sample})</span>
            </p>
            <p className="mt-2 max-w-[68ch] text-ink-2">{f.why}</p>
            <h4 className="mt-3 font-semibold">Ne yapmalı</h4>
            <div className="max-w-[68ch]">
              <Steps steps={f.steps} />
            </div>
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
              <span>
                <Topic finding={f} />
              </span>
              <CertaintyLabel certainty={f.certainty} />
              <Impact finding={f} rival={rival} />
            </p>
          </div>
        </details>
      ))}
    </div>
  );
}
