"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ReorderButtons({
  matchId,
  canUp,
  canDown,
}: {
  matchId: string;
  canUp: boolean;
  canDown: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function move(direction: "up" | "down") {
    setBusy(true);
    const res = await fetch(`/api/matches/${matchId}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ direction }),
    });
    const j = await res.json();
    setBusy(false);
    if (!j.ok) alert(j.error ?? "Taşınamadı.");
    router.refresh();
  }

  const cls = (enabled: boolean) =>
    `px-1 leading-none ${enabled ? "text-muted hover:text-foreground" : "cursor-default text-line"}`;

  return (
    <span className="inline-flex flex-col align-middle font-mono text-[10px]">
      <button
        onClick={() => canUp && move("up")}
        disabled={busy || !canUp}
        className={cls(canUp)}
        title={canUp ? "Gün içinde yukarı taşı (daha geç oynandı)" : "Sıra tarihle belirleniyor"}
      >
        ▲
      </button>
      <button
        onClick={() => canDown && move("down")}
        disabled={busy || !canDown}
        className={cls(canDown)}
        title={canDown ? "Gün içinde aşağı taşı (daha önce oynandı)" : "Sıra tarihle belirleniyor"}
      >
        ▼
      </button>
    </span>
  );
}
