import { ReactNode } from "react";

export function Section({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold">{title}</h2>
      {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-card p-4">
      {title && (
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
          {title}
        </h3>
      )}
      {children}
    </div>
  );
}

export function StatBox({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "ok" | "warn" | "bad";
}) {
  const color =
    tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : tone === "bad" ? "text-accent" : "";
  return (
    <div className="rounded-lg border border-line bg-card px-4 py-3">
      <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
      <div className={`mt-1 font-mono text-xl font-bold ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function toneOf(v: number | null, good: number, bad: number): "ok" | "warn" | "bad" | undefined {
  if (v === null) return undefined;
  if (v >= good) return "ok";
  if (v <= bad) return "bad";
  return "warn";
}
