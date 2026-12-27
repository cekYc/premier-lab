import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { seasonLabel } from "@/lib/domain/seasons";

/** Sezon seçimi adres çubuğunda durur; bağlantı paylaşılabilir. */
export function SeasonFilter({
  seasons,
  current,
  path,
}: {
  seasons: readonly string[];
  current?: string;
  path: string;
}) {
  if (seasons.length < 2 && !current) return null;
  const options = [
    { label: "Tüm sezonlar", href: path, active: !current },
    ...seasons.map((s) => ({
      label: seasonLabel(s),
      href: `${path}?season=${encodeURIComponent(s)}`,
      active: s === current,
    })),
  ];
  return (
    <nav aria-label="Sezon" className="mt-5 flex flex-wrap gap-2">
      {options.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          aria-current={o.active ? "true" : undefined}
          className={cn(
            "inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm",
            o.active ? "border-ink bg-ink font-semibold text-bg" : "border-line-strong text-ink-2 hover:text-ink"
          )}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}
