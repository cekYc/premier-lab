import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/layout";

export default function NotFound() {
  return (
    <EmptyState page title="Bu sayfa yok" actions={<ButtonLink href="/">Özete dön</ButtonLink>}>
      <p>Aradığınız maç, oyuncu ya da takım silinmiş olabilir.</p>
    </EmptyState>
  );
}
