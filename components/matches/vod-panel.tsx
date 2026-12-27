"use client";

import { ExternalLink, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { SelectField, TextField } from "@/components/ui/form";
import { Panel } from "@/components/ui/layout";
import { Notice } from "@/components/ui/notice";
import { api, useAction } from "@/lib/client/api";
import { VOD_TAGS } from "@/lib/domain/labels";
import { formatClock } from "@/lib/domain/time";
import { vodLinkAt } from "@/lib/domain/vod";
import type { VodNote } from "@/lib/domain/types";

export function VodPanel({ matchId, vodUrl, notes }: { matchId: string; vodUrl?: string; notes: VodNote[] }) {
  const base = `/api/matches/${encodeURIComponent(matchId)}`;
  const link = useAction();
  const add = useAction();
  const remove = useAction();
  const [url, setUrl] = useState(vodUrl ?? "");
  const [linkSaved, setLinkSaved] = useState(false);
  const [draft, setDraft] = useState({ time: "", roundNo: "", tag: VOD_TAGS[0] as string, note: "" });
  const [filter, setFilter] = useState<string | null>(null);

  const tags = [...new Set(notes.map((n) => n.tag))];
  const active = filter && tags.includes(filter) ? filter : null;
  const visible = active ? notes.filter((n) => n.tag === active) : notes;
  const set = (key: keyof typeof draft) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));

  const saveLink = (e: FormEvent) => {
    e.preventDefault();
    void link.run(async () => {
      const saved = await api<{ vodUrl: string | null }>("PATCH", base, { vodUrl: url });
      setUrl(saved.vodUrl ?? "");
      setLinkSaved(true);
    });
  };
  const addNote = (e: FormEvent) => {
    e.preventDefault();
    void add.run(async () => {
      await api("POST", `${base}/notes`, draft);
      setDraft((d) => ({ ...d, time: "", roundNo: "", note: "" }));
    });
  };

  return (
    <Panel>
      <form onSubmit={saveLink} className="flex flex-wrap items-end gap-2">
        <TextField
          className="min-w-60 flex-1"
          label="VOD bağlantısı"
          placeholder="YouTube ya da Twitch adresi"
          value={url}
          onChange={(e) => {
            setLinkSaved(false);
            setUrl(e.target.value);
          }}
        />
        <Button type="submit" disabled={link.busy || url === (vodUrl ?? "")}>
          Bağlantıyı kaydet
        </Button>
        {vodUrl && (
          <a href={vodUrl} target="_blank" rel="noreferrer" className={buttonClass({ variant: "quiet" })}>
            <ExternalLink aria-hidden className="size-4" />
            VOD&apos;u aç
          </a>
        )}
      </form>
      {linkSaved && !link.error && (
        <p role="status" className="mt-2 text-sm text-good">
          {url ? "Bağlantı kaydedildi." : "Bağlantı kaldırıldı."}
        </p>
      )}
      {link.error && (
        <Notice kind="error" className="mt-3">
          {link.error}
        </Notice>
      )}

      <form onSubmit={addNote} className="mt-6 grid grid-cols-2 items-end gap-3 border-t border-line pt-5 sm:grid-cols-[6rem_5rem_10rem_1fr_auto]">
        <TextField label="Zaman" placeholder="12:34" value={draft.time} onChange={set("time")} />
        <TextField label="Round" inputMode="numeric" placeholder="7" value={draft.roundNo} onChange={set("roundNo")} />
        <SelectField className="col-span-2 sm:col-span-1" label="Etiket" value={draft.tag} onChange={set("tag")}>
          {VOD_TAGS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </SelectField>
        <TextField className="col-span-2 sm:col-span-1" label="Not" placeholder="Ne oldu?" value={draft.note} onChange={set("note")} required />
        <Button type="submit" variant="primary" className="col-span-2 sm:col-span-1" disabled={add.busy || !draft.note.trim()}>
          Not ekle
        </Button>
      </form>
      {(add.error || remove.error) && (
        <Notice kind="error" className="mt-3">
          {add.error ?? remove.error}
        </Notice>
      )}

      {tags.length > 1 && (
        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Etikete göre süz">
          {[null, ...tags].map((t) => (
            <button
              key={t ?? "all"}
              type="button"
              aria-pressed={active === t}
              onClick={() => setFilter(t)}
              className={cn(
                "min-h-9 rounded-full border px-3.5 text-sm",
                active === t ? "border-ink bg-ink font-semibold text-bg" : "border-line-strong text-ink-2 hover:text-ink"
              )}
            >
              {t ?? "Tümü"} ({t ? notes.filter((n) => n.tag === t).length : notes.length})
            </button>
          ))}
        </div>
      )}

      {notes.length > 0 && (
        <ul className="mt-4 divide-y divide-line">
          {visible.map((n) => (
            <li key={n.id} className="flex items-start gap-3 py-3">
              <span className="w-20 shrink-0 text-[0.9375rem] tabular-nums">
                {n.timeSec === undefined ? (
                  n.roundNo ? `${n.roundNo}. round` : ""
                ) : vodUrl ? (
                  <a
                    href={vodLinkAt(vodUrl, n.timeSec)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-4"
                  >
                    {formatClock(n.timeSec)}
                    <ExternalLink aria-hidden className="size-3.5" />
                  </a>
                ) : (
                  formatClock(n.timeSec)
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words">{n.note}</span>
                <span className="text-sm text-ink-2">
                  {n.tag}
                  {n.timeSec !== undefined && n.roundNo && `, ${n.roundNo}. round`}
                </span>
              </span>
              <Button
                variant="quiet"
                size="sm"
                aria-label="Notu sil"
                disabled={remove.busy}
                onClick={() =>
                  remove.run(async () => {
                    await api("DELETE", `${base}/notes?noteId=${encodeURIComponent(n.id)}`);
                  })
                }
              >
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
