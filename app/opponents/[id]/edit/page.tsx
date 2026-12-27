import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TeamForm } from "@/components/team/team-form";
import { PageHeader } from "@/components/ui/layout";
import { getTeam } from "@/lib/server/store";

export const metadata: Metadata = { title: "Rakibi düzenle" };

export default async function EditOpponentPage({ params }: PageProps<"/opponents/[id]/edit">) {
  const team = getTeam((await params).id);
  if (team?.kind !== "opponent") notFound();
  return (
    <>
      <PageHeader
        back={{ href: `/opponents/${team.id}`, label: team.name }}
        title="Rakibi düzenle"
        description="Kadroyu girmek isteğe bağlıdır; yalnızca oyuncu istatistiği yazacaksanız gerekir."
      />
      <TeamForm team={team} />
    </>
  );
}
