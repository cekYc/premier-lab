"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Role, Team } from "@/lib/types";

const inp =
  "w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-accent";
const lbl = "mb-1 block text-[11px] uppercase tracking-wider text-muted";

const ROLES: { value: Role; label: string }[] = [
  { value: "duelist", label: "Duelist" },
  { value: "initiator", label: "Initiator" },
  { value: "controller", label: "Controller" },
  { value: "sentinel", label: "Sentinel" },
  { value: "flex", label: "Flex" },
];

interface Row {
  id?: string;
  name: string;
  tag: string;
  role: Role;
  agents: string;
}

export default function TeamForm({ initial }: { initial: Team | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [name, setName] = useState(initial?.name ?? "");
  const [tag, setTag] = useState(initial?.tag ?? "");
  const [division, setDivision] = useState(initial?.division?.toString() ?? "");
  const [rows, setRows] = useState<Row[]>(
    initial && initial.players.length > 0
      ? initial.players.map((p) => ({
          id: p.id,
          name: p.name,
          tag: p.tag ?? "",
          role: p.role,
          agents: p.agentPool.join(", "),
        }))
      : Array.from({ length: 5 }, () => ({ name: "", tag: "", role: "flex" as Role, agents: "" }))
  );

  const setRow = (i: number, k: keyof Row, v: string) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/team", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: initial?.id,
        name,
        tag,
        division,
        players: rows
          .filter((r) => r.name.trim())
          .map((r) => ({
            id: r.id,
            name: r.name,
            tag: r.tag,
            role: r.role,
            agentPool: r.agents
              .split(",")
              .map((a) => a.trim())
              .filter(Boolean),
          })),
      }),
    });
    const j = await res.json();
    setBusy(false);
    setMsg(j.ok ? "Kaydedildi." : j.error ?? "Kayıt başarısız.");
    if (j.ok) {
      if (j.created) router.push("/team");
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-line bg-card p-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className={lbl}>Takım adı</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Anka Esports" className={inp} />
          </div>
          <div>
            <label className={lbl}>Tag</label>
            <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="ANKA" className={inp} />
          </div>
          <div>
            <label className={lbl}>Division (ops.)</label>
            <input type="number" min={1} max={20} value={division} onChange={(e) => setDivision(e.target.value)} className={inp} />
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-line bg-card p-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
          Kadro <span className="font-normal normal-case">(senkron kullanıyorsanız otomatik dolar — buradan genelde yalnızca rol düzeltilir; API kullanmayanlar elle doldurabilir)</span>
        </h2>
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_100px_140px_1fr]">
              <input value={r.name} onChange={(e) => setRow(i, "name", e.target.value)} placeholder={`Oyuncu ${i + 1}`} className={inp} />
              <input value={r.tag} onChange={(e) => setRow(i, "tag", e.target.value)} placeholder="TAG" className={inp} />
              <select value={r.role} onChange={(e) => setRow(i, "role", e.target.value)} className={inp}>
                {ROLES.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
              <input value={r.agents} onChange={(e) => setRow(i, "agents", e.target.value)} placeholder="Ajanlar (virgülle)" className={inp} />
            </div>
          ))}
        </div>
        <button
          onClick={() => setRows([...rows, { name: "", tag: "", role: "flex", agents: "" }])}
          className="mt-3 text-sm text-muted hover:text-foreground"
        >
          + Oyuncu ekle (yedek/6. oyuncu)
        </button>
      </div>

      {msg && <p className={`text-sm ${msg === "Kaydedildi." ? "text-ok" : "text-accent"}`}>{msg}</p>}
      <button
        onClick={save}
        disabled={busy || !name.trim()}
        className="rounded-md bg-accent px-5 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "Kaydediliyor…" : "Takımı kaydet"}
      </button>
    </div>
  );
}
