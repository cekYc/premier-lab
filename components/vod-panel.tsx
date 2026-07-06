"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { VodNote } from "@/lib/types";

const inp =
  "rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-accent";

export const VOD_TAGS = [
  "pistol", "entry", "trade", "post-plant", "retake",
  "ekonomi", "setup", "iletişim", "clutch", "diğer",
];

function fmtTime(sec?: number): string {
  if (sec === undefined) return "—:—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function vodHref(url: string | undefined, timeSec?: number): string | null {
  if (!url) return null;
  if (timeSec !== undefined && (url.includes("youtube.com") || url.includes("youtu.be")))
    return `${url}${url.includes("?") ? "&" : "?"}t=${timeSec}s`;
  if (timeSec !== undefined && url.includes("twitch.tv")) {
    const h = Math.floor(timeSec / 3600), m = Math.floor((timeSec % 3600) / 60), s = timeSec % 60;
    return `${url}${url.includes("?") ? "&" : "?"}t=${h}h${m}m${s}s`;
  }
  return url;
}

export default function VodPanel({
  matchId,
  vodUrl,
  notes,
}: {
  matchId: string;
  vodUrl?: string;
  notes: VodNote[];
}) {
  const router = useRouter();
  const [url, setUrl] = useState(vodUrl ?? "");
  const [time, setTime] = useState("");
  const [roundNo, setRoundNo] = useState("");
  const [tag, setTag] = useState(VOD_TAGS[0]);
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function saveUrl() {
    setBusy(true);
    await fetch(`/api/matches/${matchId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vodUrl: url }),
    });
    setBusy(false);
    setMsg("VOD linki kaydedildi.");
    router.refresh();
  }

  async function addNote() {
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/matches/${matchId}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ time, roundNo, tag, note }),
    });
    const j = await res.json();
    setBusy(false);
    if (!j.ok) {
      setMsg(j.error ?? "Not eklenemedi.");
      return;
    }
    setTime("");
    setRoundNo("");
    setNote("");
    router.refresh();
  }

  async function deleteNote(noteId: string) {
    await fetch(`/api/matches/${matchId}/notes?noteId=${noteId}`, { method: "DELETE" });
    router.refresh();
  }

  const tagsInUse = [...new Set(notes.map((n) => n.tag))];
  const visible = filter ? notes.filter((n) => n.tag === filter) : notes;

  return (
    <div className="rounded-lg border border-line bg-card p-4">
      <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
        VOD İnceleme
      </h3>

      {/* VOD linki */}
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="VOD linki (YouTube/Twitch — zaman damgaları linke eklenir)"
          className={`${inp} min-w-64 flex-1`}
        />
        <button
          onClick={saveUrl}
          disabled={busy}
          className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-semibold hover:border-accent disabled:opacity-50"
        >
          Kaydet
        </button>
      </div>

      {/* Not ekleme */}
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={time}
          onChange={(e) => setTime(e.target.value)}
          placeholder="mm:ss"
          className={`${inp} w-20`}
          title="VOD zamanı (örn. 12:34)"
        />
        <input
          value={roundNo}
          onChange={(e) => setRoundNo(e.target.value)}
          type="number"
          min={1}
          max={30}
          placeholder="Rd"
          className={`${inp} w-16`}
          title="Round numarası (opsiyonel)"
        />
        <select value={tag} onChange={(e) => setTag(e.target.value)} className={inp}>
          {VOD_TAGS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Not — ör: 'B split'te trade mesafesi açıldı, Mert yalnız öldü'"
          className={`${inp} min-w-56 flex-1`}
          onKeyDown={(e) => e.key === "Enter" && note.trim() && addNote()}
        />
        <button
          onClick={addNote}
          disabled={busy || !note.trim()}
          className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          Ekle
        </button>
      </div>
      {msg && <p className="mt-2 text-xs text-muted">{msg}</p>}

      {/* Filtre + liste */}
      {notes.length > 0 && (
        <>
          <div className="mt-4 flex flex-wrap gap-1.5">
            <button
              onClick={() => setFilter(null)}
              className={`rounded px-2 py-0.5 text-xs ${!filter ? "bg-accent text-white" : "bg-surface text-muted hover:text-foreground"}`}
            >
              tümü ({notes.length})
            </button>
            {tagsInUse.map((t) => (
              <button
                key={t}
                onClick={() => setFilter(filter === t ? null : t)}
                className={`rounded px-2 py-0.5 text-xs ${filter === t ? "bg-accent text-white" : "bg-surface text-muted hover:text-foreground"}`}
              >
                {t} ({notes.filter((n) => n.tag === t).length})
              </button>
            ))}
          </div>
          <div className="mt-2 divide-y divide-line">
            {visible.map((n) => {
              const href = vodHref(url || vodUrl, n.timeSec);
              return (
                <div key={n.id} className="flex items-start gap-3 py-2 text-sm">
                  {href && n.timeSec !== undefined ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="w-14 shrink-0 font-mono text-xs text-accent underline-offset-2 hover:underline"
                    >
                      {fmtTime(n.timeSec)} ↗
                    </a>
                  ) : (
                    <span className="w-14 shrink-0 font-mono text-xs text-muted">
                      {fmtTime(n.timeSec)}
                    </span>
                  )}
                  {n.roundNo !== undefined && (
                    <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted">
                      R{n.roundNo}
                    </span>
                  )}
                  <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 text-[11px] text-warn">
                    {n.tag}
                  </span>
                  <span className="flex-1 leading-relaxed">{n.note}</span>
                  <button
                    onClick={() => deleteNote(n.id)}
                    className="shrink-0 text-xs text-muted hover:text-accent"
                  >
                    Sil
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
      {notes.length === 0 && (
        <p className="mt-3 text-xs text-muted">
          Henüz not yok. VOD izlerken önemli anları etiketleyin — rapor sayfasındaki bir
          bulguyu (örn. &quot;retake başarısız&quot;) çalışırken aynı etiketli anları burada filtreleyip
          arka arkaya izleyebilirsiniz.
        </p>
      )}
    </div>
  );
}
