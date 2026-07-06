import Link from "next/link";
import TeamForm from "@/components/team-form";

export const dynamic = "force-dynamic";

export default function NewTeamPage() {
  return (
    <div>
      <Link href="/team" className="text-sm text-muted hover:text-foreground">
        ← Takım sayfasına dön
      </Link>
      <h1 className="mt-2 text-2xl font-bold">Yeni takım oluştur</h1>
      <p className="mt-1 text-sm text-muted">
        Birden fazla takım çalıştırıyorsanız (ana kadro + academy gibi) her biri kendi
        maç geçmişi ve analiziyle ayrı tutulur. Kaydedince yeni takım aktif olur.
      </p>
      <div className="mt-5">
        <TeamForm initial={null} />
      </div>
    </div>
  );
}
