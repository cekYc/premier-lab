import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FlashMessage } from "@/components/shell/flash-message";
import { LogoMark } from "@/components/shell/logo";
import { BottomNav, SidebarNav, TopBarLinks } from "@/components/shell/nav";
import { TeamSwitcher } from "@/components/shell/team-switcher";
import { divisionLabel } from "@/lib/domain/game";
import type { Team } from "@/lib/domain/types";
import { activeTeam } from "@/lib/server/active-team";
import { listOwnTeams } from "@/lib/server/store";
import { savedTheme } from "@/lib/server/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Premier Lab", template: "%s · Premier Lab" },
  description: "Premier takımınız için maç analizi: ne çalışmalı, kimi nerede oynatmalı, rakibe nasıl hazırlanmalı.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f1" },
    { media: "(prefers-color-scheme: dark)", color: "#101315" },
  ],
};

/** Veri dosyası bozuksa menü yine görünmeli; hatayı sayfanın kendisi gösterir. */
async function teamsForMenu(): Promise<{ teams: Team[]; active: Team | null }> {
  try {
    return { teams: listOwnTeams(), active: await activeTeam() };
  } catch {
    return { teams: [], active: null };
  }
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = await savedTheme();
  const { teams, active } = await teamsForMenu();
  const switcher = active && (
    <TeamSwitcher
      activeId={active.id}
      teams={teams.map((t) => ({
        id: t.id,
        name: t.name,
        detail: divisionLabel(t.division) ?? "Küme girilmedi",
      }))}
    />
  );
  const brand = (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg text-lg font-bold wide">
      <LogoMark className="size-8" />
      Premier Lab
    </Link>
  );

  return (
    <html lang="tr" data-theme={theme === "system" ? undefined : theme}>
      <body>
        <a
          href="#icerik"
          className="sr-only z-50 rounded-lg bg-ink px-4 py-2 text-bg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          İçeriğe geç
        </a>
        <div className="mx-auto flex max-w-[90rem]">
          <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-line px-4 py-6 lg:flex">
            {brand}
            {switcher}
            <SidebarNav />
          </aside>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 lg:hidden">
              <div className="min-w-0">{switcher ?? <div className="px-1">{brand}</div>}</div>
              <TopBarLinks />
            </div>
            <main id="icerik" className="mx-auto max-w-5xl px-4 pt-8 pb-28 sm:px-8 lg:pt-12 lg:pb-16">
              <FlashMessage />
              {children}
              <footer className="mt-20 border-t border-line pt-5 text-sm text-ink-3">
                <p className="max-w-[80ch]">
                  Premier Lab bağımsız bir hayran projesidir. Riot Games tarafından desteklenmez ve Riot
                  Games&apos;in görüşlerini yansıtmaz.{" "}
                  <Link href="/guide#hakkinda" className="underline underline-offset-2 hover:text-ink">
                    Ayrıntılar
                  </Link>
                </p>
              </footer>
            </main>
          </div>
        </div>
        <BottomNav />
      </body>
    </html>
  );
}
