"use client";

import { useRouter } from "next/navigation";

export default function DeleteMatchButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        if (!confirm("Bu maç silinsin mi?")) return;
        await fetch(`/api/matches/${id}`, { method: "DELETE" });
        router.refresh();
      }}
      className="text-xs text-muted hover:text-accent"
      title="Maçı sil"
    >
      Sil
    </button>
  );
}
