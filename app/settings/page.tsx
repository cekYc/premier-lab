import type { Metadata } from "next";
import { SyncButton } from "@/components/matches/sync-button";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { ConnectionForm } from "@/components/team/connection-form";
import { DataPanel } from "@/components/team/data-panel";
import { DemoButton } from "@/components/team/demo-button";
import { IgnoredMatches } from "@/components/team/ignored-matches";
import { MapPoolForm } from "@/components/team/map-pool-form";
import { PlayerHistoryForm } from "@/components/team/player-history-form";
import { PageHeader, Panel, Section } from "@/components/ui/layout";
import { Notice } from "@/components/ui/notice";
import { DEMO_TEAM_ID, isDemoTeam } from "@/lib/demo/demo";
import type { Team } from "@/lib/domain/types";
import { activeTeam } from "@/lib/server/active-team";
import { maskKey, readSettings } from "@/lib/server/settings";
import { CorruptDatabaseError, getTeam } from "@/lib/server/store";
import { savedTheme, THEME_COOKIE } from "@/lib/server/theme";

export const metadata: Metadata = { title: "Ayarlar" };

/** Bu sayfa veri dosyası bozukken de açılmalı: geri yükleme burada. */
async function loadTeam(): Promise<{ team: Team | null; hasDemo: boolean; problem?: string }> {
  try {
    return { team: await activeTeam(), hasDemo: getTeam(DEMO_TEAM_ID) !== null };
  } catch (e) {
    if (e instanceof CorruptDatabaseError) return { team: null, hasDemo: false, problem: e.message };
    throw e;
  }
}

export default async function SettingsPage() {
  const { apiKey, apiKeyFromEnv, region, mapPool } = readSettings();
  const { team, hasDemo, problem } = await loadTeam();
  const real = team && !isDemoTeam(team.id) ? team : null;

  return (
    <>
      <PageHeader title="Ayarlar" />
      {problem && (
        <Notice kind="error" className="mb-6">
          {problem}
        </Notice>
      )}

      <div id="baglanti" className="scroll-mt-6">
        <h2 className="text-xl">Otomatik maç alma</h2>
        <p className="mt-1 mb-4 max-w-[68ch] text-[0.9375rem] text-ink-2">
          Premier maçlarınız HenrikDev&apos;in resmi olmayan API&apos;si üzerinden gelir. Anahtar yalnızca bu bilgisayarda durur
          ve yedek dosyasına yazılmaz.
        </p>
        <Panel>
          <ConnectionForm maskedKey={maskKey(apiKey)} fromEnv={apiKeyFromEnv} region={region} />
          {real && apiKey && (
            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
              <span className="flex-1 text-[0.9375rem]">
                <span className="font-semibold">{real.premierName ?? real.name}</span>
                {(real.premierTag ?? real.tag) && <span className="text-ink-2"> #{real.premierTag ?? real.tag}</span>}
              </span>
              <SyncButton teamId={real.id} ready />
            </div>
          )}
          {real && (real.ignoredMatches?.length ?? 0) > 0 && (
            <IgnoredMatches teamId={real.id} count={real.ignoredMatches!.length} />
          )}
        </Panel>
      </div>

      {real && (
        <Section
          title="Eski sezonlar"
          description="Otomatik alma yalnızca bu sezonu görür. Daha eski maçlar, o takımda oynamış birinin geçmişinden bulunabilir."
        >
          <Panel>
            <PlayerHistoryForm teamId={real.id} teamName={real.premierName ?? real.name} disabled={!apiKey} />
          </Panel>
        </Section>
      )}

      <Section
        id="havuz"
        title="Harita havuzu"
        description="Havuz her act değişir. Harita yasaklama önerisi yalnızca seçtiğiniz haritaları karşılaştırır."
      >
        <Panel>
          <MapPoolForm initial={mapPool} />
        </Panel>
      </Section>

      <Section title="Görünüm">
        <ThemeToggle initial={await savedTheme()} cookie={THEME_COOKIE} />
      </Section>

      <Section
        title="Veriniz"
        description="Takımlar ve maçlar bu bilgisayardaki data klasöründe durur. Büyük değişikliklerden önce otomatik yedek alınır; yine de ara sıra yedeği indirin."
      >
        <DataPanel />
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <DemoButton remove={hasDemo} />
          <span className="text-sm text-ink-2">Örnek takım kendi verinize dokunmaz.</span>
        </div>
      </Section>
    </>
  );
}
