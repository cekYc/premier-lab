import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/layout";

export function NoTeam() {
  return (
    <EmptyState
      page
      title="Önce takımınızı ekleyin"
      actions={
        <ButtonLink href="/" variant="primary">
          Kuruluma git
        </ButtonLink>
      }
    >
      <p>Bu sayfa takımınızın maçlarına göre dolar.</p>
    </EmptyState>
  );
}
