"use client";

import { useRouter } from "next/navigation";

export default function DeleteOpponentButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        if (!confirm(`"${name}" ve tüm maçları silinsin mi?`)) return;
        await fetch(`/api/opponents/${id}`, { method: "DELETE" });
        router.push("/scouting");
        router.refresh();
      }}
      className="text-xs text-muted hover:text-accent"
    >
      Rakibi sil
    </button>
  );
}
