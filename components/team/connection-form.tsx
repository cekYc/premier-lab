"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { api, useAction } from "@/lib/client/api";
import { REGION_LABEL, REGIONS, type Region } from "@/lib/domain/game";

export function ConnectionForm({ maskedKey, fromEnv, region: saved }: { maskedKey: string | null; fromEnv: boolean; region: Region }) {
  const { busy, error, run } = useAction();
  const [apiKey, setApiKey] = useState("");
  const [region, setRegion] = useState<Region>(saved);
  const [message, setMessage] = useState<string | null>(null);

  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      setMessage(null);
      await api("PUT", "/api/settings", { apiKey: apiKey || undefined, region });
      setApiKey("");
      setMessage("Kaydedildi.");
    });
  };
  const forget = () =>
    run(async () => {
      setMessage(null);
      await api("PUT", "/api/settings", { apiKey: null });
      setMessage("Anahtar silindi.");
    });

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="HenrikDev API anahtarı"
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={maskedKey ? `Kayıtlı: ${maskedKey}` : "HDEV-…"}
          hint={
            fromEnv ? (
              "Anahtar .env dosyasından okunuyor."
            ) : (
              <>
                Ücretsizdir,{" "}
                <a href="https://api.henrikdev.xyz/dashboard/" target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
                  HenrikDev panelinden
                </a>{" "}
                Discord hesabınızla alınır.
              </>
            )
          }
        />
        <SelectField label="Bölge" value={region} onChange={(e) => setRegion(e.target.value as Region)}>
          {REGIONS.map((r) => (
            <option key={r} value={r}>
              {REGION_LABEL[r]}
            </option>
          ))}
        </SelectField>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {message && !error && <Notice kind="success">{message}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>
          Kaydet
        </Button>
        {maskedKey && !fromEnv && (
          <Button variant="quiet" disabled={busy} onClick={forget}>
            Anahtarı sil
          </Button>
        )}
      </div>
    </form>
  );
}
