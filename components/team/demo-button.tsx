"use client";

import { Button } from "@/components/ui/button";
import { api, useAction } from "@/lib/client/api";

export function DemoButton({ remove = false }: { remove?: boolean }) {
  const { busy, error, run, router } = useAction();
  return (
    <>
      <Button
        disabled={busy}
        onClick={() =>
          run(async () => {
            await api(remove ? "DELETE" : "POST", "/api/demo");
            router.push("/");
          })
        }
      >
        {remove ? "Örnek takımı kaldır" : "Örnek takımla dene"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </>
  );
}
