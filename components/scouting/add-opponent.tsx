"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form";
import { Panel } from "@/components/ui/layout";
import { Notice } from "@/components/ui/notice";
import { api, useAction } from "@/lib/client/api";
import { setFlash } from "@/lib/client/flash";
import { describeSync, syncTeamRequest, syncUntilDone } from "@/lib/client/sync";
import type { SyncReport } from "@/lib/server/sync";

interface Candidate {
  name: string;
  tag?: string;
}

export function AddOpponent({ canSync, met }: { canSync: boolean; met: Candidate[] }) {
  const { busy, error, run, router } = useAction();
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [progress, setProgress] = useState("");

  const add = (candidate: Candidate, sync: boolean) =>
    run(async () => {
      setPending(sync ? candidate.name : null);
      setProgress("Maçları alınıyor…");
      let id = "";
      if (sync) {
        // İlk çağrı rakibi oluşturur, sonrakiler kalan maçları tamamlar
        const report = await syncUntilDone(async () => {
          if (id) return syncTeamRequest(id)();
          const first = await api<{ id: string; report: SyncReport }>("POST", "/api/opponents/sync", candidate);
          id = first.id;
          return first;
        }, setProgress);
        setFlash(describeSync(report));
      } else ({ id } = await api<{ id: string }>("POST", "/api/opponents", candidate));
      router.push(`/opponents/${id}`);
    });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void add({ name, tag }, canSync);
  };

  return (
    <Panel>
      <h2 className="text-lg">Rakip ekle</h2>
      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-3">
        <TextField className="min-w-52 flex-1" label="Premier takım adı" value={name} onChange={(e) => setName(e.target.value)} required />
        <TextField className="w-28" label="Etiket" value={tag} onChange={(e) => setTag(e.target.value)} />
        {canSync && (
          <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
            {busy && pending ? progress : "Bul ve maçlarını al"}
          </Button>
        )}
        <Button
          type={canSync ? "button" : "submit"}
          disabled={busy || !name.trim()}
          onClick={canSync ? () => add({ name, tag }, false) : undefined}
        >
          Elle oluştur
        </Button>
      </form>
      {canSync && (
        <p className="mt-3 text-sm text-ink-2">
          HenrikDev, verisi incelenen oyuncuların izin vermesini ister; buna rakipler de dahildir. Kurala uymayan
          anahtarlar kapatılabilir.
        </p>
      )}
      {!canSync && (
        <p className="mt-3 text-sm text-ink-2">
          Rakibin maçlarını otomatik almak için Ayarlar sayfasından API anahtarı ekleyin.
        </p>
      )}
      {canSync && met.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-[0.9375rem]">Karşılaştığınız takımlar</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {met.map((c) => (
              <Button key={`${c.name}#${c.tag ?? ""}`} size="sm" disabled={busy} onClick={() => add(c, true)}>
                {busy && pending === c.name ? "Alınıyor…" : c.name}
              </Button>
            ))}
          </div>
        </div>
      )}
      {error && (
        <Notice kind="error" className="mt-4">
          {error}
        </Notice>
      )}
    </Panel>
  );
}
