"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const inp =
  "w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-accent";
const lbl = "mb-1 block text-[11px] uppercase tracking-wider text-muted";

export default function SyncPanel({
  team,
}: {
  team: { id: string; name: string; premierName?: string; premierTag?: string } | null;
}) {
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const [keyMasked, setKeyMasked] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [region, setRegion] = useState("eu");
  const [teamName, setTeamName] = useState(team?.premierName ?? "");
  const [teamTag, setTeamTag] = useState(team?.premierTag ?? "");
  const [riotId, setRiotId] = useState("");
  const [busy, setBusy] = useState<null | "save" | "sync" | "player">(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((j) => {
        setHasKey(Boolean(j.keyMasked));
        setKeyMasked(j.keyMasked);
        setRegion(j.region);
        // takımın kendi kimliği yoksa global ayardan öner
        if (!team?.premierName && j.premierTeamName && team?.name === j.premierTeamName) {
          setTeamName(j.premierTeamName);
          setTeamTag(j.premierTeamTag);
        }
        setLoaded(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const configured = hasKey && teamName.trim().length > 0;

  async function save() {
    setBusy("save");
    setMsg(null);
    // anahtar + bölge global; Premier kimliği takım başına
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        henrikApiKey: apiKey,
        region,
        premierTeamName: teamName,
        premierTeamTag: teamTag,
      }),
    });
    if (team) {
      await fetch("/api/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: team.id, premierName: teamName, premierTag: teamTag }),
      });
    }
    const g = await fetch("/api/settings").then((r) => r.json());
    setHasKey(Boolean(g.keyMasked));
    setKeyMasked(g.keyMasked);
    setApiKey("");
    setBusy(null);
    setMsg({ ok: true, text: "Ayarlar kaydedildi." });
    router.refresh();
  }

  async function sync() {
    setBusy("sync");
    setMsg(null);
    const res = await fetch("/api/sync", { method: "POST" });
    const j = await res.json();
    setBusy(null);
    if (!j.ok) {
      setMsg({ ok: false, text: j.error });
      return;
    }
    const parts = [`${j.imported} maç içe aktarıldı`];
    if (j.skipped > 0) parts.push(`${j.skipped} zaten kayıtlıydı`);
    if (j.deferred > 0) parts.push(`${j.deferred} maç sıradaki tura kaldı — tekrar tıklayın`);
    if (j.failed?.length > 0) parts.push(`${j.failed.length} başarısız (${j.failed[0].error})`);
    if (j.teamCreated) parts.push("takım kaydı otomatik oluşturuldu");
    if (j.rosterAdded?.length > 0)
      parts.push(`kadroya eklendi: ${j.rosterAdded.join(", ")} — rollerini kontrol edin`);
    setMsg({ ok: true, text: j.message ?? parts.join(" · ") + "." });
    router.refresh();
  }

  async function syncFromPlayer() {
    setBusy("player");
    setMsg(null);
    const res = await fetch("/api/sync/player", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId: team?.id, riotId }),
    });
    const j = await res.json();
    setBusy(null);
    if (!j.ok) {
      setMsg({ ok: false, text: j.error });
      return;
    }
    const parts = [`${j.imported} maç içe aktarıldı`];
    if (j.skipped > 0) parts.push(`${j.skipped} zaten kayıtlıydı`);
    if (j.deferred > 0) parts.push(`${j.deferred} sırada — tekrar tıklayın`);
    if (j.otherTeamMatches > 0) parts.push(`${j.otherTeamMatches} maç başka takıma aitti`);
    if (j.failed?.length > 0) parts.push(`${j.failed.length} başarısız (${j.failed[0].error})`);
    if (j.rosterAdded?.length > 0) parts.push(`kadroya eklendi: ${j.rosterAdded.join(", ")}`);
    setMsg({ ok: true, text: j.message ?? parts.join(" · ") + "." });
    router.refresh();
  }

  return (
    <div className="rounded-lg border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted">
          Otomatik Maç Çekme{team ? ` — ${team.name}` : ""}
        </h2>
        {loaded && (
          <span
            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
              configured ? "bg-ok/15 text-ok" : "bg-warn/15 text-warn"
            }`}
          >
            {configured ? "HAZIR" : "KURULUM GEREKLİ"}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Premier kimliği <span className="text-foreground">takım başına</span> tutulur — her
        takım kendi geçmişini çeker. API anahtarı tektir, yalnızca bu bilgisayarda saklanır
        (<a href="https://docs.henrikdev.xyz" target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">docs.henrikdev.xyz</a>, ücretsiz).
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className={lbl}>API anahtarı {keyMasked && <span className="text-ok">(kayıtlı: {keyMasked})</span>}</label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={keyMasked ? "Değiştirmek için yeni anahtar" : "HDEV-..."}
            className={inp}
          />
        </div>
        <div>
          <label className={lbl}>Bu takımın Premier adı</label>
          <input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder={team?.name ?? "Takım adı"} className={inp} />
        </div>
        <div>
          <label className={lbl}>Premier tag</label>
          <input value={teamTag} onChange={(e) => setTeamTag(e.target.value)} placeholder="TAG" className={inp} />
        </div>
        <div>
          <label className={lbl}>Bölge</label>
          <select value={region} onChange={(e) => setRegion(e.target.value)} className={inp}>
            {["eu", "na", "ap", "kr", "latam", "br"].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          onClick={save}
          disabled={busy !== null}
          className="rounded-md border border-line bg-surface px-4 py-1.5 text-sm font-semibold hover:border-accent disabled:opacity-50"
        >
          {busy === "save" ? "Kaydediliyor…" : "Ayarları kaydet"}
        </button>
        <button
          onClick={sync}
          disabled={busy !== null || !configured}
          className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {busy === "sync" ? "Çalışıyor…" : "Şimdi senkronize et"}
        </button>
      </div>

      {/* Eski takımlar: bu sezon Premier kaydı yoksa arama takımı bulamaz —
          kadrodan bir oyuncunun geçmişi üzerinden çekilir */}
      <div className="mt-4 rounded-md border border-dashed border-line bg-surface/50 p-3">
        <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
          Takım bu sezon kayıtlı değilse (eski sezon takımı)
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Premier araması yalnızca aktif takımları görür. O takımda oynamış bir oyuncunun
          Riot ID&apos;sini girin — oyuncunun maç geçmişinden, &quot;{teamName || team?.name}&quot; adına
          oynanan tüm maçlar (eski sezonlar dahil) çekilir.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            value={riotId}
            onChange={(e) => setRiotId(e.target.value)}
            placeholder="Oyuncu Riot ID (isim#tag)"
            className={`${inp} max-w-xs`}
          />
          <button
            onClick={syncFromPlayer}
            disabled={busy !== null || !hasKey || !riotId.includes("#")}
            className="rounded-md border border-line bg-surface px-4 py-1.5 text-sm font-semibold hover:border-accent disabled:opacity-50"
          >
            {busy === "player" ? "Taranıyor…" : "Oyuncudan geçmişi çek"}
          </button>
        </div>
      </div>

      {msg && (
        <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-accent"}`}>{msg.text}</p>
      )}
    </div>
  );
}
