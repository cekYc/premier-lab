import Link from "next/link";
import { seasonLabel } from "@/lib/seasons";

// Sezon seçici — query param üzerinden çalışır, server component.
export default function SeasonFilter({
  seasons,
  current,
  basePath,
}: {
  seasons: string[];
  current?: string;
  basePath: string;
}) {
  if (seasons.length < 2 && !current) return null;
  const cls = (active: boolean) =>
    `rounded-md px-3 py-1 font-mono text-xs font-semibold transition-colors ${
      active
        ? "bg-accent text-white"
        : "border border-line bg-card text-muted hover:border-accent hover:text-foreground"
    }`;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[11px] uppercase tracking-wider text-muted">Sezon</span>
      <Link href={basePath} className={cls(!current)}>
        Tümü
      </Link>
      {seasons.map((s) => (
        <Link
          key={s}
          href={`${basePath}?season=${encodeURIComponent(s)}`}
          className={cls(current === s)}
        >
          {seasonLabel(s)}
        </Link>
      ))}
    </div>
  );
}
