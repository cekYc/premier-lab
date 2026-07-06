"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Team } from "@/lib/types";

export default function TeamSwitcher({
  teams,
  activeId,
}: {
  teams: Pick<Team, "id" | "name" | "tag">[];
  activeId: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function activate(id: string) {
    setBusy(true);
    await fetch("/api/team/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setBusy(false);
    router.refresh();
  }

  if (teams.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {teams.map((t) => {
        const active = t.id === activeId;
        return (
          <button
            key={t.id}
            onClick={() => !active && activate(t.id)}
            disabled={busy}
            className={`rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
              active
                ? "border-accent bg-accent/10 text-foreground"
                : "border-line bg-card text-muted hover:border-accent hover:text-foreground"
            }`}
            title={active ? "Aktif takım" : "Bu takıma geç"}
          >
            {t.name}
            {active && <span className="ml-1.5 text-[10px] text-accent">AKTİF</span>}
          </button>
        );
      })}
      <Link
        href="/team/new"
        className="rounded-md border border-dashed border-line px-3 py-1.5 text-sm text-muted hover:border-accent hover:text-foreground"
      >
        + Yeni takım
      </Link>
    </div>
  );
}
