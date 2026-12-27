"use client";

import { ChevronDown } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { inputBase, NumberField, SelectField, TextArea, TextField } from "@/components/ui/form";
import { Panel } from "@/components/ui/layout";
import { Notice } from "@/components/ui/notice";
import { api, useAction } from "@/lib/client/api";
import { AGENTS, MAP_NAMES } from "@/lib/domain/game";
import { MATCH_TYPE_LABEL } from "@/lib/domain/labels";
import { nextSeason, seasonLabel } from "@/lib/domain/seasons";
import { MATCH_TYPES, type Match, type Player, type PlayerMatchStats, type RoundSummary } from "@/lib/domain/types";

type Values = Record<string, string>;
const text = (v: unknown) => (v === undefined || v === null ? "" : String(v));

const PAIRS: { label: string; won: keyof RoundSummary; played: keyof RoundSummary; hint?: string }[] = [
  { label: "Pistol", won: "pistolsWon", played: "pistolsPlayed", hint: "Genelde 2 oynanır" },
  { label: "Saldırı", won: "attackWon", played: "attackPlayed" },
  { label: "Savunma", won: "defenseWon", played: "defensePlayed" },
  { label: "Plant sonrası", won: "postPlantWon", played: "plantsFor", hint: "Sizin kurduğunuz spike'lar" },
  { label: "Retake", won: "retakesWon", played: "plantsAgainst", hint: "Rakibin kurduğu spike'lar" },
  { label: "Eco", won: "ecoWon", played: "ecoPlayed" },
  { label: "Force", won: "forceWon", played: "forcePlayed" },
  { label: "Full buy", won: "fullWon", played: "fullPlayed" },
];

const STATS: { key: keyof PlayerMatchStats; label: string; help: string }[] = [
  { key: "kills", label: "K", help: "Kill" },
  { key: "deaths", label: "D", help: "Ölüm" },
  { key: "assists", label: "A", help: "Asist" },
  { key: "acs", label: "ACS", help: "Average Combat Score" },
  { key: "adr", label: "ADR", help: "Round başına hasar" },
  { key: "hsPct", label: "HS%", help: "Kafa vuruş yüzdesi" },
  { key: "kastPct", label: "KAST%", help: "KAST yüzdesi" },
  { key: "firstKills", label: "FK", help: "İlk kill" },
  { key: "firstDeaths", label: "FD", help: "İlk ölüm" },
  { key: "tradedDeaths", label: "Takas", help: "Takas edilen ölüm" },
  { key: "clutchAttempts", label: "1vX", help: "Tek kaldığı round" },
  { key: "clutchWins", label: "1vX W", help: "Kazandığı 1vX" },
];

const PAIR_INPUT = "w-full min-w-0 placeholder:text-sm";

export function MatchForm({
  teamId,
  players,
  today,
  mapPool,
  seasons,
  match,
  doneHref,
}: {
  teamId: string;
  players: Player[];
  /** Sunucunun yerel günü; tarayıcıyla farklı çıkmasın diye dışarıdan gelir. */
  today: string;
  mapPool: readonly string[];
  seasons: readonly string[];
  /** Verilirse düzenleme kipi. */
  match?: Match;
  doneHref: string;
}) {
  const { busy, error, run, router } = useAction();
  const [info, setInfo] = useState<Values>({
    date: today,
    map: match?.map ?? mapPool[0],
    opponent: text(match?.opponent),
    matchType: match?.matchType ?? "premier",
    season: match ? text(match.season) : text(seasons[0]),
    roundsWon: text(match?.roundsWon),
    roundsLost: text(match?.roundsLost),
    notes: text(match?.notes),
  });
  const [summary, setSummary] = useState<Values>(
    Object.fromEntries(PAIRS.flatMap((p) => [p.won, p.played]).map((k) => [k, text(match?.roundSummary?.[k])]))
  );
  const [sites, setSites] = useState<Values>(
    Object.fromEntries(["A", "B", "C"].map((s) => [s, text(match?.roundSummary?.siteHits?.[s])]))
  );
  const [stats, setStats] = useState<Record<string, Values>>(
    Object.fromEntries(
      players.map((p) => {
        const row = match?.playerStats.find((s) => s.playerId === p.id);
        return [p.id, Object.fromEntries(["agent" as const, ...STATS.map((s) => s.key)].map((k) => [k, text(row?.[k])]))];
      })
    )
  );

  const bind = (values: Values, set: (v: Values) => void, key: string) => ({
    value: values[key] ?? "",
    onChange: (e: { target: { value: string } }) => set({ ...values, [key]: e.target.value }),
  });
  const upcoming = seasons[0] ? nextSeason(seasons[0]) : null;
  const seasonOptions = [...new Set([...(upcoming ? [upcoming] : []), ...(match?.season ? [match.season] : []), ...seasons])];
  const maps = [...new Set([...(match ? [match.map] : []), ...mapPool, ...MAP_NAMES])];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const body = {
        ...info,
        teamId,
        summary: { ...summary, siteHits: sites },
        playerStats: players.map((p) => ({ playerId: p.id, name: p.name, ...stats[p.id] })),
      };
      if (match) await api("PUT", `/api/matches/${encodeURIComponent(match.id)}`, body);
      else await api("POST", "/api/matches", body);
      router.push(doneHref);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Panel>
        <h2 className="mb-4 text-lg">Maç</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <TextField className="col-span-2" label="Rakip" required {...bind(info, setInfo, "opponent")} />
          <NumberField label="Kazanılan round" required {...bind(info, setInfo, "roundsWon")} />
          <NumberField label="Kaybedilen round" required {...bind(info, setInfo, "roundsLost")} />
          <SelectField label="Harita" {...bind(info, setInfo, "map")}>
            {maps.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </SelectField>
          <TextField label="Tarih" type="date" required {...bind(info, setInfo, "date")} />
          <SelectField label="Tür" {...bind(info, setInfo, "matchType")}>
            {MATCH_TYPES.map((type) => (
              <option key={type} value={type}>
                {MATCH_TYPE_LABEL[type]}
              </option>
            ))}
          </SelectField>
          {seasons.length > 0 && (
            <SelectField label="Sezon" {...bind(info, setInfo, "season")}>
              {seasonOptions.map((s) => (
                <option key={s} value={s}>
                  {seasonLabel(s)}
                </option>
              ))}
              <option value="">Bilinmiyor</option>
            </SelectField>
          )}
        </div>
      </Panel>

      <Optional
        title="Round özeti"
        note="Bildiğiniz kadarını girin. Boş alan “bilinmiyor” sayılır, 0 sayılmaz."
        open={Boolean(match?.roundSummary)}
      >
        <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          {PAIRS.map((p) => (
            <fieldset key={p.label}>
              <legend className="text-sm font-medium">{p.label}</legend>
              <div className="mt-1.5 flex items-center gap-2">
                <input aria-label={`${p.label}, kazanılan`} placeholder="Kazanılan" inputMode="numeric" className={cn(inputBase, PAIR_INPUT)} {...bind(summary, setSummary, p.won)} />
                <span aria-hidden className="text-ink-3">
                  /
                </span>
                <input aria-label={`${p.label}, oynanan`} placeholder="Oynanan" inputMode="numeric" className={cn(inputBase, PAIR_INPUT)} {...bind(summary, setSummary, p.played)} />
              </div>
              {p.hint && <p className="mt-1 text-sm text-ink-2">{p.hint}</p>}
            </fieldset>
          ))}
        </div>
        <fieldset className="mt-6">
          <legend className="text-sm font-medium">Saldırıda hangi bölgeye kaç kez gittiniz?</legend>
          <div className="mt-1.5 flex gap-4">
            {["A", "B", "C"].map((s) => (
              <label key={s} className="flex items-center gap-2 font-medium">
                {s}
                <input inputMode="numeric" className={cn(inputBase, "w-20")} {...bind(sites, setSites, s)} />
              </label>
            ))}
          </div>
        </fieldset>
      </Optional>

      {players.length > 0 && (
        <Optional
          title="Oyuncu istatistikleri"
          note="Maç sonu ekranından. Oynamayan oyuncuyu boş bırakın."
          open={(match?.playerStats.length ?? 0) > 0}
        >
          <div className="overflow-x-auto" role="region" aria-label="Oyuncu istatistikleri" tabIndex={0}>
            <table className="w-full min-w-[66rem] border-separate border-spacing-x-1.5 border-spacing-y-1.5 text-sm">
              <thead className="text-left text-ink-2">
                <tr>
                  <th className="font-medium">Oyuncu</th>
                  <th className="font-medium">Ajan</th>
                  {STATS.map((s) => (
                    <th key={s.key} className="font-medium">
                      <abbr title={s.help} className="no-underline">
                        {s.label}
                      </abbr>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {players.map((p) => {
                  const row = stats[p.id];
                  const setRow = (v: Values) => setStats({ ...stats, [p.id]: v });
                  return (
                    <tr key={p.id}>
                      <th scope="row" className="pr-2 text-left text-[0.9375rem] font-semibold whitespace-nowrap">
                        {p.name}
                      </th>
                      <td>
                        <select aria-label={`${p.name}, ajan`} className={cn(inputBase, "w-36 px-2 text-sm")} {...bind(row, setRow, "agent")}>
                          <option value="">Seçin</option>
                          {[...new Set([...(row.agent ? [row.agent] : []), ...p.agentPool, ...AGENTS])].map((a) => (
                            <option key={a}>{a}</option>
                          ))}
                        </select>
                      </td>
                      {STATS.map((s) => (
                        <td key={s.key}>
                          <input
                            aria-label={`${p.name}, ${s.help}`}
                            inputMode="decimal"
                            className={cn(inputBase, "w-16 px-2 text-center text-sm")}
                            {...bind(row, setRow, s.key)}
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Optional>
      )}

      <Panel>
        <TextArea label="Maç notu (isteğe bağlı)" {...bind(info, setInfo, "notes")} />
      </Panel>

      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button onClick={() => router.push(doneHref)}>Vazgeç</Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Kaydediliyor…" : match ? "Değişiklikleri kaydet" : "Maçı kaydet"}
        </Button>
      </div>
    </form>
  );
}

function Optional({ title, note, open, children }: { title: string; note: string; open: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-xl border border-line bg-surface">
      <summary className="flex items-center gap-4 px-5 py-4">
        <span className="flex-1">
          <span className="block text-lg font-bold wide">{title}</span>
          <span className="block text-sm text-ink-2">{note}</span>
        </span>
        <ChevronDown aria-hidden className="size-5 text-ink-2 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-5 pt-1 pb-5">{children}</div>
    </details>
  );
}
