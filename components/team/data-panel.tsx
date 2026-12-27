"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Notice } from "@/components/ui/notice";
import { api, useAction } from "@/lib/client/api";

export function DataPanel() {
  const { busy, error, run } = useAction();
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  /** Dosya seçtirir; seçim yapılmadan vazgeçilirse hiçbir şey olmaz. */
  const restore = async (): Promise<boolean> => {
    const chosen = await new Promise<File | null>((resolve) => {
      const input = file.current!;
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.oncancel = () => resolve(null);
      input.value = "";
      input.click();
    });
    if (!chosen) return true;
    return run(async () => {
      setMessage(null);
      const r = await api<{ teams: number; matches: number }>("PUT", "/api/data", await chosen.text());
      setMessage(`Geri yüklendi: ${r.teams} takım, ${r.matches} maç. Önceki veriniz yedeklendi.`);
    });
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <a href="/api/data" download className={buttonClass()}>
          <Download aria-hidden className="size-4" />
          Yedeği indir
        </a>
        <ConfirmButton
          title="Yedek geri yüklensin mi?"
          body={<p>Şu anki bütün veri, seçeceğiniz dosyadakiyle değiştirilir. Önce şu anki veri yedeklenir.</p>}
          confirmLabel="Dosya seç"
          busy={busy}
          error={error}
          onConfirm={restore}
        >
          <Upload aria-hidden className="size-4" />
          Yedekten geri yükle
        </ConfirmButton>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Yedek dosyası" />
        <ConfirmButton
          variant="danger"
          title="Bütün veri silinsin mi?"
          body={<p>Bütün takımlar, rakipler ve maçlar silinir. Silmeden önce data/backups klasörüne yedek alınır.</p>}
          confirmLabel="Hepsini sil"
          busy={busy}
          error={error}
          onConfirm={() =>
            run(async () => {
              await api("DELETE", "/api/data");
              setMessage("Bütün veri silindi. Yedeği data/backups klasöründe.");
            })
          }
        >
          Her şeyi sil
        </ConfirmButton>
      </div>
      {(error || message) && (
        <Notice kind={error ? "error" : "success"} className="mt-4">
          {error ?? message}
        </Notice>
      )}
    </div>
  );
}
