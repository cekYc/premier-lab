import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./cn";

export function PageHeader({
  title,
  description,
  back,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="mb-8">
      {back && (
        <Link
          href={back.href}
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] wrap-anywhere sm:text-[2rem]">{title}</h1>
          {description && <p className="mt-2 max-w-[62ch] text-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

export function Section({
  title,
  description,
  action,
  children,
  id,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section className="mt-12" aria-labelledby={id} >
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 id={id} className="text-xl">
            {title}
          </h2>
          {description && <p className="mt-1 max-w-[68ch] text-[0.9375rem] text-ink-2">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-xl border border-line bg-surface p-5", className)}>{children}</div>
  );
}

export function EmptyState({
  title,
  children,
  actions,
  page = false,
}: {
  title: string;
  /** Sayfanın tek içeriğiyse başlığı h1 olur. */
  page?: boolean;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const Heading = page ? "h1" : "h2";
  return (
    <div className="rounded-xl border border-dashed border-line-strong px-6 py-10">
      <Heading className="text-xl">{title}</Heading>
      <div className="mt-2 max-w-[60ch] text-ink-2">{children}</div>
      {actions && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Geniş tablolar sayfayı değil kendi kutusunu kaydırır. */
export function TableFrame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div
      className="relative overflow-x-auto rounded-xl border border-line bg-surface"
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      {children}
    </div>
  );
}

export const tableClass = {
  table: "w-full border-collapse text-[0.9375rem] tabular-nums",
  head: "border-b border-line text-left text-sm text-ink-2",
  th: "px-4 py-3 font-medium whitespace-nowrap",
  row: "border-b border-line last:border-0",
  td: "px-4 py-3 whitespace-nowrap",
  /** İlk sütun yatay kaydırmada yerinde kalır; satırın kime ait olduğu görünür. */
  rowHead: "sticky left-0 z-10 bg-surface px-4 py-3 text-left whitespace-nowrap",
  corner: "sticky left-0 z-10 bg-surface px-4 py-3 font-medium whitespace-nowrap",
};
