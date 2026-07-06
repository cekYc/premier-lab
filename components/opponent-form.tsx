"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const inp =
  "w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-accent";

export default function OpponentForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [playersText, setPlayersText] = useState("");
  const [busy, setBusy] = useState<"sync" | "manual" | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Önerilen yol: Premier'dan otomatik — takımı bulur, maçlarını çeker
  async function autoSync() {
    setBusy("sync");
    setMsg(null);
    const res = await fetch("/api/opponents/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, tag }),
    });
    const j = await res.json();
    setBusy(null);
    if (!j.ok) {
      setMsg({ ok: false, text: j.error ?? "Çekilemedi." });
      if (j.teamId) router.refresh();
      return;
    }
    router.push(`/scouting/${j.teamId}`);
    router.refresh();
  }

  // Fallback: yalnızca kayıt oluştur, maçları manuel gir
  async function manualCreate() {
    setBusy("manual");
    setMsg(null);
    const players = playersText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((n) => ({ name: n, role: "flex" }));
    const res = await fetch("/api/opponents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, tag, players }),
    });
    const j = await res.json();
    setBusy(null);
    if (!j.ok) {
      setMsg({ ok: false, text: j.error ?? "Kayıt başarısız." });
      return;
    }
    router.push(`/scouting/${j.id}`);
    router.refresh();
  }

  return (
    <div className="rounded-lg border border-line bg-card p-4">
      <h2 className="text-xs font-bold uppercase tracking-wider text-muted">
        Rakip ekle
      </h2>
      <p className="mt-1 text-sm text-muted">
        Oyun içi Premier takım adını yazın — <span className="text-foreground">Otomatik çek</span>{" "}
        takımı bulur ve maç geçmişini round detayıyla indirir (senkron ayarları gerekli).
        API'de olmayan rakipler için manuel kayıt + elle maç girişi de var.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_110px_auto_auto]">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Premier takım adı" className={inp} />
        <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Tag (ops.)" className={inp} />
        <button
          onClick={autoSync}
          disabled={!!busy || !name.trim()}
          className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {busy === "sync" ? "Çekiliyor…" : "⟳ Otomatik çek"}
        </button>
        <button
          onClick={manualCreate}
          disabled={!!busy || !name.trim()}
          className="rounded-md border border-line bg-surface px-4 py-1.5 text-sm font-semibold hover:border-accent disabled:opacity-50"
        >
          {busy === "manual" ? "…" : "Manuel oluştur"}
        </button>
      </div>
      <input
        value={playersText}
        onChange={(e) => setPlayersText(e.target.value)}
        placeholder="Manuel kayıt için oyuncular, virgülle (opsiyonel)"
        className={`${inp} mt-2`}
      />
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-accent"}`}>{msg.text}</p>}
    </div>
  );
}
