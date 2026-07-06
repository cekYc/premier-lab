"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const btn =
  "rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-semibold hover:border-accent disabled:opacity-50";

export default function DataPanel() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function restore(file: File) {
    setBusy(true);
    setMsg(null);
    const text = await file.text();
    const res = await fetch("/api/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: text,
    });
    const j = await res.json();
    setBusy(false);
    setMsg(
      j.ok
        ? { ok: true, text: `Geri yüklendi: ${j.teams} takım, ${j.matches} maç. (Önceki veri otomatik yedeklendi.)` }
        : { ok: false, text: j.error ?? "Geri yükleme başarısız." }
    );
    if (j.ok) router.refresh();
  }

  async function reset() {
    if (
      !confirm(
        "TÜM veriler silinecek ve temiz bir başlangıç yapılacak.\nMevcut veri data/backups/ altına otomatik yedeklenir.\n\nDevam edilsin mi?"
      )
    )
      return;
    setBusy(true);
    const res = await fetch("/api/reset", { method: "POST" });
    const j = await res.json();
    setBusy(false);
    setMsg({
      ok: true,
      text: j.backup ? "Temizlendi. Önceki veri yedeklendi." : "Temizlendi.",
    });
    router.refresh();
  }

  async function loadDemo() {
    if (!confirm("Demo verisi yüklenecek; mevcut veri otomatik yedeklenip DEĞİŞTİRİLECEK. Devam?"))
      return;
    setBusy(true);
    await fetch("/api/seed", { method: "POST" });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="rounded-lg border border-line bg-card p-4">
      <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Veri Yönetimi</h2>
      <p className="mt-1 text-sm text-muted">
        Veriler bilgisayarınızda <code className="rounded bg-surface px-1 text-xs">data/db.json</code>{" "}
        dosyasında tutulur. Yıkıcı her işlemden önce{" "}
        <code className="rounded bg-surface px-1 text-xs">data/backups/</code> altına otomatik
        yedek alınır. Düzenli olarak &quot;Yedeği indir&quot; ile dışarı da alın.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href="/api/export" className={btn} download>
          Yedeği indir (.json)
        </a>
        <button onClick={() => fileRef.current?.click()} disabled={busy} className={btn}>
          Yedekten geri yükle
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) restore(f);
            e.target.value = "";
          }}
        />
        <button onClick={loadDemo} disabled={busy} className={btn}>
          Demo verisini yükle
        </button>
        <button
          onClick={reset}
          disabled={busy}
          className="rounded-md border border-accent/50 bg-surface px-3 py-1.5 text-sm font-semibold text-accent hover:bg-accent/10 disabled:opacity-50"
        >
          Temiz başlangıç (tümünü sil)
        </button>
      </div>
      {msg && (
        <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-accent"}`}>{msg.text}</p>
      )}
    </div>
  );
}
