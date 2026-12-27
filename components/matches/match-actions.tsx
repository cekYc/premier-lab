"use client";

import { ArrowDown, ArrowUp, Trash2, type LucideIcon } from "lucide-react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { api, useAction } from "@/lib/client/api";

export function DeleteMatchButton({
  id,
  name,
  downloaded,
  redirectTo,
  iconOnly = false,
}: {
  id: string;
  name: string;
  downloaded: boolean;
  redirectTo?: string;
  iconOnly?: boolean;
}) {
  const { busy, error, run, router } = useAction();
  return (
    <ConfirmButton
      variant="quiet"
      size={iconOnly ? "sm" : "md"}
      aria-label={iconOnly ? `${name} maçını sil` : undefined}
      title="Maç silinsin mi?"
      body={
        <p>
          {name} ve ona ait VOD notları silinecek.
          {downloaded && " Otomatik güncelleme bu maçı bir daha getirmez; isterseniz Ayarlar'dan geri alabilirsiniz."}
        </p>
      }
      confirmLabel="Maçı sil"
      busy={busy}
      error={error}
      onConfirm={() =>
        run(async () => {
          await api("DELETE", `/api/matches/${id}`);
          if (redirectTo) router.push(redirectTo);
        })
      }
    >
      <Trash2 aria-hidden className="size-4" />
      {!iconOnly && "Sil"}
    </ConfirmButton>
  );
}

/** Aynı gün oynanan maçların sırası yanlışsa düzeltir. */
export function ReorderButtons({
  id,
  name,
  canMoveLater,
  canMoveEarlier,
}: {
  id: string;
  name: string;
  canMoveLater: boolean;
  canMoveEarlier: boolean;
}) {
  const { busy, error, run } = useAction();
  const move = (direction: "later" | "earlier", allowed: boolean) => {
    if (busy || !allowed) return;
    void run(async () => {
      await api("POST", `/api/matches/${id}/move`, { direction });
    });
  };
  // "disabled" klavye odağını düşürürdü; düğme yerinde kalır, basılamaz
  const button = (direction: "later" | "earlier", allowed: boolean, label: string, Icon: LucideIcon) => (
    <button
      type="button"
      aria-disabled={!allowed || busy}
      aria-label={`${name}: ${label}`}
      onClick={() => move(direction, allowed)}
      className="flex size-9 items-center justify-center rounded-md text-ink-2 hover:bg-sunken hover:text-ink aria-disabled:cursor-default aria-disabled:opacity-30"
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
  return (
    <span className="inline-flex items-center">
      {error && (
        <span role="alert" className="mr-2 text-sm text-bad">
          {error}
        </span>
      )}
      {button("later", canMoveLater, "daha geç oynandı, yukarı taşı", ArrowUp)}
      {button("earlier", canMoveEarlier, "daha erken oynandı, aşağı taşı", ArrowDown)}
    </span>
  );
}
