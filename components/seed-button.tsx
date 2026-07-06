"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SeedButton({ label = "Demo verisini yükle" }: { label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        if (!confirm("Mevcut tüm veriler demo verisiyle DEĞİŞTİRİLECEK. Devam?")) return;
        setBusy(true);
        await fetch("/api/seed", { method: "POST" });
        setBusy(false);
        router.refresh();
      }}
      className="rounded-md border border-line bg-card px-4 py-2 text-sm font-semibold hover:border-accent disabled:opacity-50"
    >
      {busy ? "Yükleniyor…" : label}
    </button>
  );
}
