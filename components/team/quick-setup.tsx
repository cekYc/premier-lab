"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { api, useAction } from "@/lib/client/api";
import { setFlash } from "@/lib/client/flash";
import { describeSync, syncTeamRequest, syncUntilDone } from "@/lib/client/sync";
import { REGION_LABEL, REGIONS, type Region } from "@/lib/domain/game";

/** İlk kurulum: anahtar + Premier adı → takım, kadro ve maçlar kendiliğinden gelir. */
export function QuickSetup({ hasKey, region: savedRegion }: { hasKey: boolean; region: Region }) {
  const { busy, error, run, router } = useAction();
  const [apiKey, setApiKey] = useState("");
  const [region, setRegion] = useState<Region>(savedRegion);
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [teamId, setTeamId] = useState<string | null>(null);
  const [progress, setProgress] = useState("Takım aranıyor…");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      setProgress("Takım aranıyor…");
      await api("PUT", "/api/settings", { apiKey: apiKey || undefined, region });
      const identity = { name, tag, premierName: name, premierTag: tag };
      // İlk deneme başarısız olduysa ikinci bir takım açma, adı düzelt
      let id = teamId;
      if (id) await api("PUT", `/api/teams/${id}`, identity);
      else id = (await api<{ id: string }>("POST", "/api/teams", identity)).id;
      setTeamId(id);
      let saved = 0;
      const call = async () => {
        const result = await syncTeamRequest(id)();
        saved += result.report.added;
        return result;
      };
      try {
        const report = await syncUntilDone(call, setProgress);
        setFlash(describeSync(report));
      } catch (err) {
        // Maç indiyse takım kalır, kalanı sonra alınır; hiç inmediyse boş takım bırakma
        if (saved === 0) {
          await api("DELETE", `/api/teams/${id}`);
          setTeamId(null);
          throw err;
        }
      }
      router.push("/");
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <TextField
          label="Premier takım adı"
          placeholder="Oyundakiyle aynı"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <TextField label="Etiket" placeholder="ABC" value={tag} onChange={(e) => setTag(e.target.value)} required />
      </div>
      <SelectField label="Bölge" value={region} onChange={(e) => setRegion(e.target.value as Region)}>
        {REGIONS.map((r) => (
          <option key={r} value={r}>
            {REGION_LABEL[r]}
          </option>
        ))}
      </SelectField>
      <TextField
        label="HenrikDev API anahtarı"
        type="password"
        autoComplete="off"
        placeholder={hasKey ? "Kayıtlı; değiştirmek için yazın" : "HDEV-…"}
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
        required={!hasKey}
        hint={
          <>
            Ücretsizdir.{" "}
            <a
              href="https://api.henrikdev.xyz/dashboard/"
              target="_blank"
              rel="noreferrer"
              className="font-medium underline underline-offset-2"
            >
              HenrikDev panelinden
            </a>{" "}
            Discord hesabınızla alınır, yalnızca bu bilgisayarda saklanır.
          </>
        }
      />
      {error && <Notice kind="error">{error}</Notice>}
      <Button type="submit" variant="primary" disabled={busy} className="w-full">
        {busy ? progress : "Takımı kur ve maçları al"}
      </Button>
    </form>
  );
}
