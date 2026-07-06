"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Kendi maçlarınızdan tanınan rakipler — tek tıkla scouting'e çekilir.
export default function OpponentQuickAdd({
  candidates,
}: {
  candidates: { name: string; tag?: string }[];
}) {
  const router = useRouter();
  const [busyName, setBusyName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (candidates.length === 0) return null;

  async function add(c: { name: string; tag?: string }) {
    setBusyName(c.name);
    setError(null);
    const res = await fetch("/api/opponents/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: c.name, tag: c.tag }),
    });
    const j = await res.json();
    setBusyName(null);
    if (!j.ok) {
      setError(`${c.name}: ${j.error}`);
      return;
    }
    router.push(`/scouting/${j.teamId}`);
    router.refresh();
  }

  return (
    <div className="mt-4">
      <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
        Karşılaştığınız rakipler — tek tıkla çek
      </h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {candidates.map((c) => (
          <button
            key={c.name}
            onClick={() => add(c)}
            disabled={busyName !== null}
            className="rounded-md border border-dashed border-line bg-card px-3 py-1.5 text-sm text-muted hover:border-accent hover:text-foreground disabled:opacity-50"
          >
            {busyName === c.name ? "Çekiliyor…" : `+ ${c.name}${c.tag ? `#${c.tag}` : ""}`}
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-sm text-accent">{error}</p>}
    </div>
  );
}
