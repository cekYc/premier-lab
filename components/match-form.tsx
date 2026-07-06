"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Match, Player } from "@/lib/types";

const MAPS = ["Ascent", "Bind", "Haven", "Split", "Lotus", "Sunset", "Icebox", "Breeze", "Fracture", "Pearl", "Abyss", "Corrode"];

const inp =
  "w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-accent";
const lbl = "mb-1 block text-[11px] uppercase tracking-wider text-muted";

type PS = Record<string, string>;

const str = (v: unknown): string => (v === undefined || v === null ? "" : String(v));

export default function MatchForm({
  players,
  teamId,
  redirectTo = "/",
  initial,
  matchId,
}: {
  players: Player[];
  teamId?: string;
  redirectTo?: string;
  initial?: Match;   // düzenleme modu: form bu maçla ön-doldurulur
  matchId?: string;  // düzenleme modu: PUT /api/matches/{matchId}
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<PS>({
    date: (initial?.date ?? new Date().toISOString()).slice(0, 10),
    map: initial?.map ?? MAPS[0],
    opponent: initial?.opponent ?? "",
    matchType: initial?.matchType ?? "premier",
    roundsWon: str(initial?.roundsWon),
    roundsLost: str(initial?.roundsLost),
  });
  const s0 = initial?.roundSummary;
  const [sum, setSum] = useState<PS>({
    pistolsWon: str(s0?.pistolsWon), pistolsPlayed: str(s0?.pistolsPlayed),
    attackWon: str(s0?.attackWon), attackPlayed: str(s0?.attackPlayed),
    defenseWon: str(s0?.defenseWon), defensePlayed: str(s0?.defensePlayed),
    ecoWon: str(s0?.ecoWon), ecoPlayed: str(s0?.ecoPlayed),
    forceWon: str(s0?.forceWon), forcePlayed: str(s0?.forcePlayed),
    fullWon: str(s0?.fullWon), fullPlayed: str(s0?.fullPlayed),
    plantsFor: str(s0?.plantsFor), postPlantWon: str(s0?.postPlantWon),
    plantsAgainst: str(s0?.plantsAgainst), retakesWon: str(s0?.retakesWon),
  });
  const [site, setSite] = useState<PS>({
    A: str(s0?.siteHits?.A),
    B: str(s0?.siteHits?.B),
    C: str(s0?.siteHits?.C),
  });
  const [stats, setStats] = useState<Record<string, PS>>(
    Object.fromEntries(
      players.map((p): [string, PS] => {
        const ps = initial?.playerStats.find((x) => x.playerId === p.id);
        return [
          p.id,
          ps
            ? {
                agent: str(ps.agent),
                kills: str(ps.kills), deaths: str(ps.deaths), assists: str(ps.assists),
                acs: str(ps.acs), adr: str(ps.adr),
                hsPct: str(ps.hsPct), kastPct: str(ps.kastPct),
                firstKills: str(ps.firstKills), firstDeaths: str(ps.firstDeaths),
                tradedDeaths: str(ps.tradedDeaths),
                clutchAttempts: str(ps.clutchAttempts), clutchWins: str(ps.clutchWins),
              }
            : {},
        ];
      })
    )
  );

  const setM = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setMeta({ ...meta, [k]: e.target.value });
  const setS = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setSum({ ...sum, [k]: e.target.value });
  const setP = (pid: string, k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setStats({ ...stats, [pid]: { ...stats[pid], [k]: e.target.value } });

  async function submit() {
    setBusy(true);
    setError(null);
    const siteHits: Record<string, number> = {};
    for (const [s, v] of Object.entries(site))
      if (v !== "" && Number(v) > 0) siteHits[s] = Number(v);

    const res = await fetch(matchId ? `/api/matches/${matchId}` : "/api/matches", {
      method: matchId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...meta,
        teamId,
        summary: { ...sum, siteHits: Object.keys(siteHits).length ? siteHits : undefined },
        playerStats: players.map((p) => ({ playerId: p.id, ...stats[p.id] })),
      }),
    });
    const j = await res.json();
    setBusy(false);
    if (!j.ok) {
      setError(j.error ?? "Kayıt başarısız.");
      return;
    }
    router.push(redirectTo);
    router.refresh();
  }

  const numInp = (v: PS, set: (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => void, k: string, ph = "") => (
    <input type="number" min={0} value={v[k] ?? ""} onChange={set(k)} placeholder={ph} className={inp} />
  );

  return (
    <div className="space-y-6">
      {/* Maç bilgisi */}
      <div className="rounded-lg border border-line bg-card p-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">Maç bilgisi</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className={lbl}>Tarih</label>
            <input type="date" value={meta.date} onChange={setM("date")} className={inp} />
          </div>
          <div>
            <label className={lbl}>Harita</label>
            <select value={meta.map} onChange={setM("map")} className={inp}>
              {(MAPS.includes(meta.map) ? MAPS : [meta.map, ...MAPS]).map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={lbl}>Rakip</label>
            <input value={meta.opponent} onChange={setM("opponent")} placeholder="Takım adı" className={inp} />
          </div>
          <div>
            <label className={lbl}>Tür</label>
            <select value={meta.matchType} onChange={setM("matchType")} className={inp}>
              <option value="premier">Premier</option>
              <option value="scrim">Scrim</option>
              <option value="tournament">Turnuva</option>
            </select>
          </div>
          <div>
            <label className={lbl}>Kazanılan round</label>
            <input type="number" min={0} value={meta.roundsWon} onChange={setM("roundsWon")} placeholder="13" className={inp} />
          </div>
          <div>
            <label className={lbl}>Kaybedilen round</label>
            <input type="number" min={0} value={meta.roundsLost} onChange={setM("roundsLost")} placeholder="7" className={inp} />
          </div>
        </div>
      </div>

      {/* Round özeti */}
      <div className="rounded-lg border border-line bg-card p-4">
        <h2 className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">
          Round özeti <span className="font-normal normal-case">(bildiklerini doldur — boş bırakılan metrik &quot;veri yok&quot; sayılır, asla 0 sayılmaz)</span>
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["pistolsWon", "Pistol kazanılan (0-2)"],
              ["pistolsPlayed", "Pistol oynanan (2)"],
              ["attackWon", "Attack kazanılan"],
              ["attackPlayed", "Attack oynanan"],
              ["defenseWon", "Defense kazanılan"],
              ["defensePlayed", "Defense oynanan"],
              ["ecoWon", "Eco kazanılan"],
              ["ecoPlayed", "Eco oynanan"],
              ["forceWon", "Force kazanılan"],
              ["forcePlayed", "Force oynanan"],
              ["fullWon", "Full-buy kazanılan"],
              ["fullPlayed", "Full-buy oynanan"],
              ["plantsFor", "Plant sayınız"],
              ["postPlantWon", "Plant sonrası kazanılan"],
              ["plantsAgainst", "Rakip plant sayısı"],
              ["retakesWon", "Retake kazanılan"],
            ] as const
          ).map(([k, label]) => (
            <div key={k}>
              <label className={lbl}>{label}</label>
              {numInp(sum, setS, k)}
            </div>
          ))}
        </div>
        <div className="mt-3">
          <label className={lbl}>Attack&apos;ta gidilen site sayıları (okunabilirlik analizi için)</label>
          <div className="flex gap-3">
            {(["A", "B", "C"] as const).map((s) => (
              <div key={s} className="flex items-center gap-1.5">
                <span className="font-mono text-sm text-muted">{s}</span>
                <input
                  type="number"
                  min={0}
                  value={site[s]}
                  onChange={(e) => setSite({ ...site, [s]: e.target.value })}
                  className={`${inp} w-20`}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Oyuncu istatistikleri (kadro tanımlıysa) */}
      {players.length > 0 && (
      <div className="rounded-lg border border-line bg-card p-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
          Oyuncu istatistikleri <span className="font-normal normal-case">(maç sonu ekranından; Takas D / 1vX gibi ekranda olmayanları VOD'dan sayabilir veya boş bırakabilirsiniz)</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1020px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="py-1 pr-2">Oyuncu</th>
                <th className="px-1 py-1">Ajan</th>
                <th className="px-1 py-1">K</th>
                <th className="px-1 py-1">D</th>
                <th className="px-1 py-1">A</th>
                <th className="px-1 py-1">ACS</th>
                <th className="px-1 py-1">ADR</th>
                <th className="px-1 py-1">HS%</th>
                <th className="px-1 py-1">KAST%</th>
                <th className="px-1 py-1">FK</th>
                <th className="px-1 py-1">FD</th>
                <th className="px-1 py-1" title="Ölümlerinin kaçı takım arkadaşınca takas edildi">Takas D</th>
                <th className="px-1 py-1" title="1vX durumuna kaç kez kaldı">1vX</th>
                <th className="px-1 py-1" title="Kazanılan clutch sayısı">1vX W</th>
              </tr>
            </thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.id}>
                  <td className="py-1 pr-2 font-semibold whitespace-nowrap">{p.name}</td>
                  <td className="px-1 py-1">
                    <input value={stats[p.id]?.agent ?? ""} onChange={setP(p.id, "agent")} placeholder={p.agentPool[0] ?? ""} className={`${inp} w-24`} />
                  </td>
                  {(["kills", "deaths", "assists", "acs", "adr", "hsPct", "kastPct", "firstKills", "firstDeaths", "tradedDeaths", "clutchAttempts", "clutchWins"] as const).map((k) => (
                    <td key={k} className="px-1 py-1">
                      <input type="number" min={0} value={stats[p.id]?.[k] ?? ""} onChange={setP(p.id, k)} className={`${inp} w-16`} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {error && <p className="text-sm text-accent">{error}</p>}
      <button
        onClick={submit}
        disabled={busy}
        className="rounded-md bg-accent px-5 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "Kaydediliyor…" : matchId ? "Değişiklikleri kaydet" : "Maçı kaydet"}
      </button>
    </div>
  );
}
