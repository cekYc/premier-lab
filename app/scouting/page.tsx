import Link from "next/link";
import OpponentForm from "@/components/opponent-form";
import OpponentQuickAdd from "@/components/opponent-quick-add";
import { pct } from "@/lib/analysis/metrics";
import { activeTeam } from "@/lib/active-team";
import { listMatches, listOpponents } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ScoutingPage() {
  const opponents = listOpponents();

  // Kendi maçlarından tanınan, henüz scout edilmemiş rakipler
  const own = await activeTeam();
  const norm = (x: string) => x.trim().toLowerCase();
  const existingNames = new Set(opponents.map((o) => norm(o.name)));
  const candMap = new Map<string, { name: string; tag?: string }>();
  for (const m of own ? listMatches(own.id) : []) {
    if (!m.opponent || m.opponent === "Rakip") continue;
    if (existingNames.has(norm(m.opponent))) continue;
    if (!candMap.has(norm(m.opponent)))
      candMap.set(norm(m.opponent), { name: m.opponent, tag: m.opponentTag });
  }
  const candidates = [...candMap.values()];

  return (
    <div>
      <h1 className="text-2xl font-bold">Rakip Scouting</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Rakibinizin maçlarını girin (VOD, Premier maç geçmişi veya izlediğiniz maçlardan);
        aynı teşhis motoru tersinden çalışır: onların zayıflığı sizin oyun planınız olur.
        Üstüne harita pick/ban önerisi üretilir.
      </p>

      <div className="mt-5">
        <OpponentForm />
        <OpponentQuickAdd candidates={candidates} />
      </div>

      {opponents.length === 0 ? (
        <p className="mt-8 text-sm text-muted">
          Henüz rakip yok. Bir sonraki maçınızın rakibini ekleyerek başlayın — 3-4 maç
          verisi bile veto ve oyun planı için yeterli sinyal verir.
        </p>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {opponents.map((o) => {
            const ms = listMatches(o.id);
            const wins = ms.filter((m) => m.result === "win").length;
            return (
              <Link
                key={o.id}
                href={`/scouting/${o.id}`}
                className="rounded-lg border border-line bg-card p-4 transition-colors hover:border-accent"
              >
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold">{o.name}</span>
                  {o.tag && <span className="font-mono text-xs text-muted">#{o.tag}</span>}
                </div>
                <div className="mt-2 text-sm text-muted">
                  {ms.length === 0 ? (
                    "Maç verisi yok — ekleyin"
                  ) : (
                    <>
                      {ms.length} maç · WR{" "}
                      <span className={wins / ms.length >= 0.5 ? "text-warn" : "text-ok"}>
                        {pct(wins / ms.length)}
                      </span>
                    </>
                  )}
                </div>
                <div className="mt-1 text-xs text-muted">
                  Rapor ve veto önerisi →
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
