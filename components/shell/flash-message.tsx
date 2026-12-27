"use client";

import { X } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { setFlash, useFlash } from "@/lib/client/flash";

/** Önceki sayfada biten işlemin sonucu; kapatılana kadar durur. */
export function FlashMessage() {
  const message = useFlash();
  if (!message) return null;
  return (
    <div className="relative mb-6">
      <Notice kind="success" className="pr-12">
        {message}
      </Notice>
      <button
        type="button"
        onClick={() => setFlash(null)}
        aria-label="Mesajı kapat"
        className="absolute top-1.5 right-1.5 flex size-9 items-center justify-center rounded-md text-good hover:bg-surface"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
