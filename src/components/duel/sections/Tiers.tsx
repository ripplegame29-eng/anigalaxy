"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { CATALOG, cardDef } from "@/lib/cards/catalog";
import { RANKS } from "@/lib/cards/config";
import { useCards, view } from "@/lib/cards/client";
import { GameCard } from "../../cards/GameCard";
import { Ico } from "../../cards/icons";
import { SecShell, type SecId } from "./Shell";

interface TierCard {
  id: string;
  rank: number;
  copies: number;
  owners: number;
}
interface Owner {
  place: number;
  nick: string;
  copies: number;
  level: number;
  foil: boolean;
}
interface Owners {
  cardId: string;
  copies: number;
  owners: number;
  firstNick: string;
  list: Owner[];
}

export function TiersPage({ onBack, onNav }: { onBack: () => void; onNav: (id: SecId) => void }) {
  const { state: s } = useCards();
  const [data, setData] = useState<{ players: number; cards: TierCard[] } | null>(null);
  const [rank, setRank] = useState(4);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"rare" | "pop">("rare");
  const [open, setOpen] = useState<string | null>(null);
  const [owners, setOwners] = useState<Owners | null>(null);
  useEffect(() => {
    void view<{ players: number; cards: TierCard[] }>("tiers").then((r) => r.ok && setData(r.data));
  }, []);
  useEffect(() => {
    if (!open) return;
    void view<Owners>("owners", `&id=${encodeURIComponent(open)}`).then((r) => r.ok && setOwners(r.data));
  }, [open]);
  const mine = useMemo(() => new Set((s?.inventory ?? []).map((c) => c.cardId)), [s]);
  const byRank = useMemo(() => {
    const m = new Map<string, TierCard>((data?.cards ?? []).map((c) => [c.id, c]));
    return RANKS.map((r) =>
      CATALOG.filter((c) => c.rank === r.id).map((c) => m.get(c.id) ?? { id: c.id, rank: c.rank, copies: 0, owners: 0 }),
    );
  }, [data]);
  const found = (data?.cards ?? []).filter((c) => c.owners > 0).length;
  const list = byRank[rank]
    .filter((c) => !q || `${cardDef(c.id)?.name} ${cardDef(c.id)?.series}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (sort === "rare" ? a.owners - b.owners || a.copies - b.copies : b.owners - a.owners));
  const r = RANKS[rank];
  const od = open ? cardDef(open) : null;

  return (
    <SecShell id="tiers" kicker="Кто чем владеет" title="Тир-лист" onBack={onBack} onNav={onNav}>
      <div className="gx-tl" style={{ "--rc": r.color } as CSSProperties}>
        <aside className="tl-pillars">
          {[...RANKS].reverse().map((x) => {
            const all = byRank[x.id];
            const f = all.filter((c) => c.owners > 0).length;
            return (
              <button key={x.id} type="button" className={rank === x.id ? "on" : ""} onClick={() => setRank(x.id)} style={{ "--rc": x.color } as CSSProperties}>
                <b>{x.short}</b>
                <span>
                  <small>{x.name}</small>
                  <em>
                    {f}/{all.length}
                  </em>
                </span>
                <i style={{ height: `${(f / Math.max(1, all.length)) * 100}%` }} />
              </button>
            );
          })}
          <div className="tl-total">
            <b>{found}</b>
            <small>из {CATALOG.length} найдено</small>
            <b>{data?.players ?? "—"}</b>
            <small>коллекционеров</small>
          </div>
        </aside>
        <section className="tl-main">
          <div className="tl-head">
            <h2 style={{ color: r.color }}>
              {r.short} · {r.name}
            </h2>
            <label className="sx-search">
              <Ico name="search" size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Герой или аниме" />
            </label>
            <div className="sx-seg">
              <button type="button" className={sort === "rare" ? "on" : ""} onClick={() => setSort("rare")}>
                Самые редкие
              </button>
              <button type="button" className={sort === "pop" ? "on" : ""} onClick={() => setSort("pop")}>
                Популярные
              </button>
            </div>
          </div>
          <div className="tl-grid">
            {list.map((c, i) => (
              <button key={c.id} type="button" className={`tl-cell${c.owners === 0 ? " none" : ""}${mine.has(c.id) ? " mine" : ""}`} onClick={() => {
                  setOwners(null);
                  setOpen(c.id);
                }} style={{ animationDelay: `${Math.min(i, 30) * 0.02}s` }}>
                <GameCard cardId={c.id} stats={false} sizes="150px" />
                <span className="tl-own">
                  <Ico name="user" size={12} /> {c.owners}
                </span>
                {mine.has(c.id) ? <span className="tl-mine">У вас</span> : null}
                <b>{cardDef(c.id)?.name}</b>
              </button>
            ))}
          </div>
        </section>
      </div>
      {open && od ? (
        <div className="al-view" onClick={() => setOpen(null)}>
          <div className="al-view-in" onClick={(e) => e.stopPropagation()} style={{ "--rc": RANKS[od.rank].color } as CSSProperties}>
            <div className="al-view-card">
              <GameCard cardId={od.id} live sizes="340px" />
            </div>
            <div className="al-view-info">
              <small>
                {RANKS[od.rank].name} · {od.series}
              </small>
              <h2>{od.name}</h2>
              {!owners ? (
                <p>Загружаем владельцев…</p>
              ) : (
                <>
                  <div className="al-stats">
                    <span>
                      <Ico name="user" size={16} />
                      <b>{owners.owners}</b>
                      <small>владельцев</small>
                    </span>
                    <span>
                      <Ico name="grid" size={16} />
                      <b>{owners.copies}</b>
                      <small>копий</small>
                    </span>
                    <span>
                      <Ico name="star" size={16} />
                      <b>{owners.firstNick || "—"}</b>
                      <small>нашёл первым</small>
                    </span>
                  </div>
                  <div className="tl-owners">
                    {owners.list.length === 0 ? <p className="sx-empty">Этой карты ещё ни у кого нет</p> : null}
                    {owners.list.slice(0, 12).map((o) => (
                      <div key={o.place} className="tl-owner">
                        <b>{o.place}</b>
                        <span>{o.nick}</span>
                        <em>
                          ×{o.copies} · ур. {o.level}
                          {o.foil ? " · фольга" : ""}
                        </em>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <button type="button" className="sx-btn ghost" onClick={() => setOpen(null)}>
                Закрыть
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </SecShell>
  );
}
