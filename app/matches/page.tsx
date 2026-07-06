import Link from "next/link";
import DeleteMatchButton from "@/components/delete-match-button";
import ReorderButtons from "@/components/reorder-buttons";
import SyncButton from "@/components/sync-button";
import { activeTeam } from "@/lib/active-team";
import { listMatches } from "@/lib/store";

export const dynamic = "force-dynamic";

const SOURCE_TR: Record<string, string> = {
  manual: "manuel",
  henrikdev: "henrikdev",
  riot: "riot",
  other: "diğer",
};

export default async function MatchesPage() {
  const team = await activeTeam();
  const matches = team ? listMatches(team.id) : [];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Maçlar</h1>
        <div className="flex items-start gap-2">
          <SyncButton />
          <Link
            href="/matches/new"
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            Maç ekle
          </Link>
        </div>
      </div>

      {!team ? (
        <p className="mt-8 text-muted">
          Önce <Link href="/team" className="text-accent underline">takım oluşturun</Link>.
        </p>
      ) : matches.length === 0 ? (
        <p className="mt-8 text-muted">Henüz maç yok.</p>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3 py-2">Tarih</th>
                <th className="px-3 py-2">Harita</th>
                <th className="px-3 py-2">Rakip</th>
                <th className="px-3 py-2">Skor</th>
                <th className="px-3 py-2">Tür</th>
                <th className="px-3 py-2">Kaynak</th>
                <th className="px-3 py-2">Detay</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {matches.map((m, i) => {
                const day = m.date.slice(0, 10);
                const canUp = i > 0 && matches[i - 1].date.slice(0, 10) === day;
                const canDown =
                  i < matches.length - 1 && matches[i + 1].date.slice(0, 10) === day;
                return (
                <tr key={m.id} className="bg-card">
                  <td className="px-3 py-2 text-xs text-muted">
                    {(canUp || canDown) && (
                      <ReorderButtons matchId={m.id} canUp={canUp} canDown={canDown} />
                    )}
                    <span className={canUp || canDown ? "ml-1.5" : ""}>
                      {new Date(m.date).toLocaleDateString("tr-TR")}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      href={`/matches/${m.id}`}
                      className="font-semibold underline-offset-2 hover:text-accent hover:underline"
                    >
                      {m.map}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-muted">{m.opponent}</td>
                  <td className="px-3 py-2">
                    <span className={`font-mono font-bold ${m.result === "win" ? "text-ok" : m.result === "loss" ? "text-accent" : "text-warn"}`}>
                      {m.roundsWon}-{m.roundsLost}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted">
                    {m.matchType}
                    {m.season && (
                      <span className="ml-1.5 rounded bg-surface px-1 py-0.5 font-mono text-[10px]">
                        {m.season}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted">{SOURCE_TR[m.source] ?? m.source}</td>
                  <td className="px-3 py-2 text-xs text-muted">
                    {m.rounds ? `${m.rounds.length} round detaylı` : "özet"}
                    {(m.vodNotes?.length ?? 0) > 0 && (
                      <span className="ml-1 text-warn" title={`${m.vodNotes!.length} VOD notu`}>
                        · {m.vodNotes!.length} not
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span className="inline-flex items-center gap-3">
                      {(!m.rounds || m.rounds.length === 0) && (
                        <Link
                          href={`/matches/${m.id}/edit`}
                          className="text-xs text-muted hover:text-foreground"
                        >
                          Düzenle
                        </Link>
                      )}
                      <DeleteMatchButton id={m.id} />
                    </span>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
