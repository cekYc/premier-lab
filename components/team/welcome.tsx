import { LogoMark } from "@/components/shell/logo";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/layout";
import { readSettings } from "@/lib/server/settings";
import { DemoButton } from "./demo-button";
import { QuickSetup } from "./quick-setup";

/** Henüz takım yokken görülen ilk ekran. */
export function Welcome() {
  const { apiKey, region } = readSettings();
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[1fr_24rem]">
      <div className="lg:pt-4">
        <LogoMark className="size-14 lg:hidden" />
        <h1 className="mt-5 text-4xl sm:text-5xl lg:mt-0">Bu hafta ne çalışmalısınız?</h1>
        <p className="mt-5 max-w-[52ch] text-lg text-ink-2">
          Premier Lab maçlarınızı inceler ve en çok round kaybettiren{" "}
          <span className="font-semibold text-ink marked">üç şeyi</span> söyler. Her birinin yanında kanıtı ve
          antrenmanda ne yapacağınız yazar.
        </p>
        <dl className="mt-10 grid gap-6 sm:grid-cols-2">
          <div>
            <dt className="font-semibold">Az veriyle konuşmaz</dt>
            <dd className="mt-1 text-ink-2">Şansla açıklanabilen farkları zayıflık diye göstermez.</dd>
          </div>
          <div>
            <dt className="font-semibold">Veriniz sizde kalır</dt>
            <dd className="mt-1 text-ink-2">Her şey bu bilgisayardaki tek bir dosyada durur.</dd>
          </div>
        </dl>
        <div className="mt-10 border-t border-line pt-6">
          <p className="mb-3 text-ink-2">Önce bir bakmak ya da maçları elle girmek isterseniz:</p>
          <div className="flex flex-wrap items-center gap-2">
            <DemoButton />
            <ButtonLink href="/team/new" variant="quiet">
              Takımı elle kur
            </ButtonLink>
          </div>
        </div>
      </div>
      <Panel className="p-6">
        <h2 className="mb-5 text-xl">Takımınızı bağlayın</h2>
        <QuickSetup hasKey={Boolean(apiKey)} region={region} />
      </Panel>
    </div>
  );
}
