"use client";

import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/layout";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <EmptyState
      page
      title="Sayfa açılamadı"
      actions={
        <>
          <Button variant="primary" onClick={() => retry()}>
            Yeniden dene
          </Button>
          <ButtonLink href="/settings">Ayarlar</ButtonLink>
        </>
      }
    >
      <p>
        Yeniden deneyin. Sorun sürerse Ayarlar sayfasını açın: veri dosyanız okunamıyorsa nedeni orada yazar ve bir yedeği
        geri yükleyebilirsiniz. Verinize dokunulmadı.
      </p>
    </EmptyState>
  );
}
