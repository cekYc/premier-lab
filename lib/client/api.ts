"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

/** API çağrısı. Başarısızsa kullanıcıya gösterilebilir bir mesajla hata fırlatır. */
export async function api<T = unknown>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  body?: unknown
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error("Uygulamaya ulaşılamadı. Sunucu penceresi açık mı?");
  }
  const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
  if (!json?.ok) throw new Error(json?.error ?? `İşlem tamamlanamadı (HTTP ${res.status}).`);
  return json as T;
}

/** Tek bir işlemin "sürüyor / hata" durumu. Bitince sayfa verisi yenilenir. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    /** İşlem başarılıysa true döner. */
    async (action: () => Promise<void>): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        await action();
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Beklenmeyen bir hata oluştu.");
        return false;
      } finally {
        setBusy(false);
        router.refresh();
      }
    },
    [router]
  );
  return { busy, error, setError, run, router };
}
