"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { useAction } from "@/lib/client/api";
import { describeSync, syncPlayerRequest, syncUntilDone } from "@/lib/client/sync";

export function PlayerHistoryForm({ teamId, teamName, disabled }: { teamId: string; teamName: string; disabled: boolean }) {
  const { busy, error, run } = useAction();
  const [riotId, setRiotId] = useState("");
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      setMessage(null);
      setProgress(null);
      const report = await syncUntilDone(syncPlayerRequest(teamId, riotId), setProgress);
      setMessage(describeSync(report));
    });
  };

  return (
    <form onSubmit={submit}>
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          className="min-w-60 flex-1"
          label="Oyuncunun Riot ID'si"
          placeholder="Ad#ETİKET"
          value={riotId}
          onChange={(e) => setRiotId(e.target.value)}
          disabled={disabled}
          required
        />
        <Button type="submit" disabled={disabled || busy || !riotId.includes("#")}>
          {busy ? (progress ?? "Aranıyor…") : "Eski maçları bul"}
        </Button>
      </div>
      <p className="mt-2 text-sm text-ink-2">
        {disabled ? "Önce API anahtarını kaydedin." : `Yalnızca "${teamName}" adıyla oynanan maçlar alınır.`}
      </p>
      {(error || message) && (
        <Notice kind={error ? "error" : "success"} className="mt-4">
          {error ?? message}
        </Notice>
      )}
    </form>
  );
}
