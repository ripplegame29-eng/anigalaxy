"use client";

import { CardsApp } from "../../cards/CardsApp";
import { AlbumPage } from "./Album";
import { ShopPage } from "./Shop";
import { CampaignPage, RaidPage, type PlayFn } from "./Pve";
import { AuctionPage } from "./Auction";
import { ProgressPage } from "./Progress";
import { SeasonPage } from "./Season";
import { TiersPage } from "./Tiers";
import { TradePage } from "./Trade";
import { ForgePage } from "./Forge";
import { SharpenPage } from "./Sharpen";
import { SEC_LIST, SecShell, type SecId } from "./Shell";

export type { SecId };

/** Страница раздела внутри игры: у каждого раздела своя сцена */
export function SectionPage({ id, onBack, onNav, onPlay }: { id: SecId; onBack: () => void; onNav: (id: SecId) => void; onPlay: PlayFn }) {
  if (id === "campaign") return <CampaignPage onBack={onBack} onNav={onNav} onPlay={onPlay} />;
  if (id === "raid") return <RaidPage onBack={onBack} onNav={onNav} onPlay={onPlay} />;
  if (id === "forge") return <ForgePage onBack={onBack} onNav={onNav} />;
  if (id === "packs") return <ShopPage onBack={onBack} onNav={onNav} initial="packs" />;
  if (id === "sharpen") return <SharpenPage onBack={onBack} onNav={onNav} />;
  if (id === "collection") return <AlbumPage onBack={onBack} onNav={onNav} />;
  if (id === "auction") return <AuctionPage onBack={onBack} onNav={onNav} />;
  if (id === "trade") return <TradePage onBack={onBack} onNav={onNav} />;
  if (id === "progress") return <ProgressPage onBack={onBack} onNav={onNav} />;
  if (id === "season") return <SeasonPage onBack={onBack} onNav={onNav} />;
  if (id === "shop") return <ShopPage onBack={onBack} onNav={onNav} initial="packs" />;
  if (id === "tiers") return <TiersPage onBack={onBack} onNav={onNav} />;
  const name = SEC_LIST.find((x) => x.id === id)?.name ?? "";
  return (
    <SecShell id={id} kicker="Хроники Бесконечности" title={name} onBack={onBack} onNav={onNav}>
      <div className="sx-legacy">
        <CardsApp key={id} initialTab={id as never} embedded />
      </div>
    </SecShell>
  );
}
