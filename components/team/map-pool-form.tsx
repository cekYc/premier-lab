"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Notice } from "@/components/ui/notice";
import { api, useAction } from "@/lib/client/api";
import { MAP_NAMES } from "@/lib/domain/game";

export function MapPoolForm({ initial }: { initial: readonly string[] }) {
  const { busy, error, run } = useAction();
  const [pool, setPool] = useState<readonly string[]>(initial);
  const [stored, setStored] = useState<readonly string[]>(initial);
  const [saved, setSaved] = useState(false);
  const changed = [...pool].sort().join() !== [...stored].sort().join();

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Havuzdaki haritalar">
        {MAP_NAMES.map((m) => {
          const on = pool.includes(m);
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setSaved(false);
                setPool(on ? pool.filter((x) => x !== m) : [...pool, m]);
              }}
              className={cn(
                "min-h-10 rounded-full border px-4 text-[0.9375rem]",
                on ? "border-ink bg-ink font-semibold text-bg" : "border-line-strong text-ink-2 hover:text-ink"
              )}
            >
              {m}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center gap-4">
        <Button
          disabled={busy || !changed}
          onClick={() =>
            run(async () => {
              await api("PUT", "/api/settings", { mapPool: MAP_NAMES.filter((m) => pool.includes(m)) });
              setStored(pool);
              setSaved(true);
            })
          }
        >
          Havuzu kaydet
        </Button>
        <span className="text-sm text-ink-2">{saved && !changed ? "Kaydedildi." : `${pool.length} harita seçili`}</span>
      </div>
      {error && (
        <Notice kind="error" className="mt-3">
          {error}
        </Notice>
      )}
    </div>
  );
}
