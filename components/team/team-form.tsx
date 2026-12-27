"use client";

import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { SelectField, TextField } from "@/components/ui/form";
import { Panel } from "@/components/ui/layout";
import { Notice } from "@/components/ui/notice";
import { api, useAction } from "@/lib/client/api";
import { AGENTS, DIVISIONS } from "@/lib/domain/game";
import { ROLE_LABEL } from "@/lib/domain/labels";
import { ROLES, type Player, type Role, type Team } from "@/lib/domain/types";

interface Row {
  key: string;
  id?: string;
  name: string;
  tag: string;
  role: Role;
  guessed: boolean;
  agentPool: string[];
}

const toRow = (p: Player): Row => ({
  key: p.id,
  id: p.id,
  name: p.name,
  tag: p.tag ?? "",
  role: p.role,
  guessed: Boolean(p.roleGuessed),
  agentPool: p.agentPool,
});

let nextKey = 0;
const emptyRow = (role: Role = "flex"): Row => ({
  key: `new-${nextKey++}`,
  name: "",
  tag: "",
  role,
  guessed: false,
  agentPool: [],
});

export function TeamForm({ team }: { team: Team | null }) {
  const { busy, error, run, router } = useAction();
  const [saved, setSaved] = useState(false);
  const [info, setInfo] = useState({
    name: team?.name ?? "",
    tag: team?.tag ?? "",
    division: team?.division ? String(team.division) : "",
    premierName: team?.premierName ?? "",
    premierTag: team?.premierTag ?? "",
  });
  const [rows, setRows] = useState<Row[]>(() =>
    team?.players.length ? team.players.map(toRow) : ROLES.map((r) => emptyRow(r))
  );
  const [removed, setRemoved] = useState<string[]>([]);

  const bind = (key: keyof typeof info) => ({
    value: info[key],
    onChange: (e: { target: { value: string } }) => {
      setSaved(false);
      setInfo({ ...info, [key]: e.target.value });
    },
  });
  const change = (key: string, patch: Partial<Row>) => {
    setSaved(false);
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const remove = (row: Row) => {
    setSaved(false);
    setRows((list) => list.filter((r) => r.key !== row.key));
    if (row.id) setRemoved((ids) => [...ids, row.id!]);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const body = {
        ...info,
        players: rows
          .filter((r) => r.name.trim())
          .map(({ id, name, tag, role, agentPool }) => ({ id, name, tag, role, agentPool })),
        removedPlayerIds: removed,
      };
      if (team) {
        const { players } = await api<{ players: Player[] }>("PUT", `/api/teams/${team.id}`, body);
        // Yeni oyuncuların kimliğini sunucu verir; ikinci kayıtta çift eklenmesinler
        setRows(players.map(toRow));
        setRemoved([]);
        setSaved(true);
      } else {
        await api("POST", "/api/teams", body);
        router.push("/");
      }
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Panel>
        <h2 className="mb-4 text-lg">Bilgiler</h2>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem_14rem]">
          <TextField label="Takım adı" required {...bind("name")} />
          <TextField label="Etiket" {...bind("tag")} />
          <SelectField label="Küme" {...bind("division")}>
            <option value="">Seçilmedi</option>
            {DIVISIONS.map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </SelectField>
        </div>
        <details className="group mt-5" open={Boolean(info.premierName) && info.premierName !== info.name}>
          <summary className="inline-flex items-center gap-1.5 text-[0.9375rem] text-ink-2 hover:text-ink">
            Oyundaki adı farklı mı?
            <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_8rem]">
            <TextField
              label="Oyundaki Premier adı"
              hint="Maçlar bu adla bulunur. Boşsa takım adı kullanılır."
              {...bind("premierName")}
            />
            <TextField label="Premier etiketi" {...bind("premierTag")} />
          </div>
        </details>
      </Panel>

      <Panel>
        <h2 className="text-lg">Kadro</h2>
        <p className="mt-1 mb-4 text-[0.9375rem] text-ink-2">
          Oyuncular rolüne göre değerlendirilir. &ldquo;Tahmin&rdquo; yazan roller oynanan ajanlardan çıkarıldı; yanlışsa
          düzeltin.
        </p>
        <ul className="divide-y divide-line">
          {rows.map((r, i) => (
            <li key={r.key} className="grid grid-cols-[1fr_6rem_auto] items-end gap-3 py-4 sm:grid-cols-[1fr_7rem_12rem_auto]">
              <TextField label="Ad" value={r.name} onChange={(e) => change(r.key, { name: e.target.value })} placeholder={`Oyuncu ${i + 1}`} />
              <TextField label="Etiket" value={r.tag} onChange={(e) => change(r.key, { tag: e.target.value })} />
              <SelectField
                className="max-sm:order-4 max-sm:col-span-2"
                label={r.guessed ? "Rol (tahmin)" : "Rol"}
                value={r.role}
                onChange={(e) => change(r.key, { role: e.target.value as Role, guessed: false })}
              >
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABEL[role]}
                  </option>
                ))}
              </SelectField>
              <Button variant="quiet" aria-label={`${r.name || `Oyuncu ${i + 1}`}, kadrodan çıkar`} onClick={() => remove(r)}>
                <Trash2 aria-hidden className="size-4" />
              </Button>
              <AgentPicker className="order-5 col-span-full" value={r.agentPool} onChange={(agentPool) => change(r.key, { agentPool })} />
            </li>
          ))}
        </ul>
        <Button className="mt-2" onClick={() => setRows((list) => [...list, emptyRow()])}>
          <Plus aria-hidden className="size-4" />
          Oyuncu ekle
        </Button>
      </Panel>

      {error && <Notice kind="error">{error}</Notice>}
      {saved && !error && <Notice kind="success">Kaydedildi.</Notice>}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={busy || !info.name.trim()}>
          {busy ? "Kaydediliyor…" : team ? "Kaydet" : "Takımı oluştur"}
        </Button>
      </div>
    </form>
  );
}

function AgentPicker({ value, onChange, className }: { value: string[]; onChange: (v: string[]) => void; className?: string }) {
  const agents = [...new Set([...AGENTS, ...value])];
  return (
    <details className={cn("group", className)}>
      <summary className="inline-flex max-w-full items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
        <span className="truncate">Ajanlar: {value.length > 0 ? value.join(", ") : "seçilmedi"}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-3 flex flex-wrap gap-2">
        {agents.map((a) => {
          const on = value.includes(a);
          return (
            <button
              key={a}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((v) => v !== a) : [...value, a])}
              className={cn(
                "min-h-9 rounded-full border px-3 text-sm",
                on ? "border-ink bg-ink font-semibold text-bg" : "border-line-strong text-ink-2 hover:text-ink"
              )}
            >
              {a}
            </button>
          );
        })}
      </div>
    </details>
  );
}
