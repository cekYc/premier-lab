"use client";

import { Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { api, useAction } from "@/lib/client/api";

export function DeleteTeamButton({ id, name, doneHref, label }: { id: string; name: string; doneHref: string; label: string }) {
  const { busy, error, run, router } = useAction();
  return (
    <ConfirmButton
      variant="quiet"
      title={`${name} silinsin mi?`}
      body={<p>Takım bütün maçlarıyla birlikte silinecek. Önce otomatik yedek alınır.</p>}
      confirmLabel="Sil"
      busy={busy}
      error={error}
      onConfirm={() =>
        run(async () => {
          await api("DELETE", `/api/teams/${id}`);
          router.push(doneHref);
        })
      }
    >
      <Trash2 aria-hidden className="size-4" />
      {label}
    </ConfirmButton>
  );
}
