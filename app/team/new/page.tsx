import type { Metadata } from "next";
import { TeamForm } from "@/components/team/team-form";
import { PageHeader } from "@/components/ui/layout";

export const metadata: Metadata = { title: "Yeni takım" };

export default function NewTeamPage() {
  return (
    <>
      <PageHeader
        back={{ href: "/", label: "Özet" }}
        title="Yeni takım"
        description="Her takımın maçları ve analizi ayrı tutulur. Menüden istediğiniz an geçiş yaparsınız."
      />
      <TeamForm team={null} />
    </>
  );
}
