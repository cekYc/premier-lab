"use client";

import { Button } from "@/components/ui/button";
import { api, useAction } from "@/lib/client/api";

export function IgnoredMatches({ teamId, count }: { teamId: string; count: number }) {
  const { busy, error, run } = useAction();
  return (
    <p className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-[0.9375rem] text-ink-2">
      Sildiğiniz {count} maç güncellemede atlanıyor.
      <Button size="sm" disabled={busy} onClick={() => run(async () => void (await api("DELETE", `/api/teams/${teamId}/ignored`)))}>
        Yeniden alınabilsin
      </Button>
      {error && <span className="text-bad">{error}</span>}
    </p>
  );
}
