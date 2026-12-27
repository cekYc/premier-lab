"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Notice } from "@/components/ui/notice";
import { useAction } from "@/lib/client/api";
import { describeSync, syncTeamRequest, syncUntilDone } from "@/lib/client/sync";

export function SyncButton({ teamId, ready, label = "Maçları güncelle" }: { teamId: string; ready: boolean; label?: string }) {
  const { busy, error, run } = useAction();
  const [message, setMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  if (!ready)
    return (
      <Link
        href="/settings#baglanti"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 text-[0.9375rem] font-semibold hover:bg-sunken"
      >
        <RefreshCw aria-hidden className="size-4" />
        Otomatik güncellemeyi kur
      </Link>
    );

  const sync = () =>
    run(async () => {
      setMessage(null);
      setProgress(null);
      const report = await syncUntilDone(syncTeamRequest(teamId), setProgress);
      setMessage(describeSync(report));
    });

  return (
    <div className="contents">
      <Button onClick={sync} disabled={busy}>
        <RefreshCw aria-hidden className={cn("size-4", busy && "animate-spin")} />
        {busy ? (progress ?? "Güncelleniyor…") : label}
      </Button>
      {(error || message) && (
        <Notice kind={error ? "error" : "success"} className="order-last basis-full">
          {error ?? message}
        </Notice>
      )}
    </div>
  );
}
