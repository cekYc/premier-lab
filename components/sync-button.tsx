"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SyncButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function sync() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/sync", { method: "POST" });
    const j = await res.json();
    setBusy(false);
    if (!j.ok) {
      setMsg({ ok: false, text: j.error });
      return;
    }
    const parts = [`${j.imported} yeni maç`];
    if (j.skipped > 0) parts.push(`${j.skipped} güncel`);
    if (j.deferred > 0) parts.push(`${j.deferred} sırada — tekrar tıklayın`);
    if (j.failed?.length > 0) parts.push(`${j.failed.length} hata`);
    if (j.rosterAdded?.length > 0) parts.push(`kadroya yeni oyuncu: ${j.rosterAdded.join(", ")}`);
    setMsg({ ok: true, text: j.message ?? parts.join(" · ") });
    router.refresh();
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        onClick={sync}
        disabled={busy}
        className="rounded-md border border-line bg-card px-4 py-2 text-sm font-semibold hover:border-accent disabled:opacity-50"
        title="Premier maç geçmişini HenrikDev'den çeker"
      >
        {busy ? "Senkronize ediliyor…" : "⟳ Otomatik çek"}
      </button>
      {msg && (
        <span className={`text-xs ${msg.ok ? "text-ok" : "text-accent"}`}>
          {msg.text}
          {!msg.ok && (
            <>
              {" "}
              <Link href="/team" className="underline underline-offset-2">
                Ayarlar →
              </Link>
            </>
          )}
        </span>
      )}
    </span>
  );
}
