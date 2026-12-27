import type { Metadata } from "next";
import { DeleteTeamButton } from "@/components/team/delete-team-button";
import { NoTeam } from "@/components/team/no-team";
import { TeamForm } from "@/components/team/team-form";
import { PageHeader } from "@/components/ui/layout";
import { activeTeam } from "@/lib/server/active-team";

export const metadata: Metadata = { title: "Takım" };

export default async function TeamPage() {
  const team = await activeTeam();
  if (!team) return <NoTeam />;
  return (
    <>
      <PageHeader
        title="Takım"
        actions={<DeleteTeamButton id={team.id} name={team.name} doneHref="/" label="Takımı sil" />}
      />
      <TeamForm key={team.id} team={team} />
    </>
  );
}
