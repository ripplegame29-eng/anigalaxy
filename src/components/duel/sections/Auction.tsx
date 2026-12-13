"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { cardDef } from "@/lib/cards/catalog";
import { AUCTION, RANKS } from "@/lib/cards/config";
import { act, useCards, view } from "@/lib/cards/client";
import { useAccount } from "@/lib/use-account";
import { GameCard } from "../../cards/GameCard";
import { fmtLeft, toast, useBusy, useNow } from "../../cards/common";
import { Cur, Ico } from "../../cards/icons";
import { CardDrawer, SecShell, freeCard, type SecId } from "./Shell";

interface Lot {
  id: number;
  sellerNick: string;
  cardId: string;
  foil: boolean;
  level: number;
  rank: number;
  startPrice: number;
  bid: number;
  bidderNick: string;
  bids: number;
  endsAt: number;
  status: string;
  minNext: number;
}
interface Data {
  lots: Lot[];
  mine: { selling: Lot[]; bidding: Lot[]; closed: Lot[] };
}
const HOURS = [1, 6, 12, 24, 48];

export function AuctionPage({ onBack, onNav }: { onBack: () => void; onNav: (id: SecId) => void }) {
  const { state: s } = useCards();
  const me = useAccount()?.nickname ?? "";
  const now = useNow();
  const [tab, setTab] = useState<"market" | "mine" | "sell">("market");
  const [rank, setRank] = useState(-1);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("ending");
  const [data, setData] = useState<Data | null>(null);
  const [bidFor, setBidFor] = useState<Lot | null>(null);
  const [amount, setAmount] = useState(0);
  const [sellId, setSellId] = useState<number | null>(null);
  const [price, setPrice] = useState(100);
  const [hours, setHours] = useState(24);
  const [busy, run] = useBusy();

  const load = useCallback(async () => {
    const r = await view<Data>("auction", `&rank=${rank}&q=${encodeURIComponent(q)}&sort=${sort}`);
    if (r.ok) setData(r.data);
  }, [rank, q, sort]);
  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    const id = setInterval(() => void load(), 15000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, [load, s?.wallet.diamonds]);

  const sellable = useMemo(() => (s?.inventory ?? []).filter(freeCard), [s]);
  const sellCard = sellable.find((c) => c.id === sellId) ?? null;
  const active = data?.mine.selling.length ?? 0;

  const bid = () =>
    run(async () => {
      if (!bidFor) return;
      const r = await act("auction-bid", { id: bidFor.id, amount });
      if (!r.ok) return toast(r.error, true);
      toast("Ставка принята");
      setBidFor(null);
      void load();
    });
  const create = () =>
    run(async () => {
      if (!sellCard) return;
      const r = await act("auction-create", { id: sellCard.id, price, hours });
      if (!r.ok) return toast(r.error, true);
      toast("Лот выставлен");
      setSellId(null);
      setTab("mine");
      void load();
    });

  const lot = (l: Lot, mine = false) => {
    const left = l.endsAt - now;
    const total = 24 * 3600_000;
    const lead = l.bidderNick === me;
    return (
      <article key={l.id} className={`au-lot${left < 600_000 ? " hot" : ""}${lead ? " lead" : ""}`} style={{ "--rc": RANKS[l.rank].color, "--t": `${Math.max(0, Math.min(1, left / total)) * 100}` } as CSSProperties}>
        <div className="au-lot-card">
          <GameCard cardId={l.cardId} foil={l.foil} level={l.level} stats={false} sizes="200px" />
          <span className="au-timer">
            <i />
            <Ico name="clock" size={13} /> {left > 0 ? fmtLeft(left) : "Завершён"}
          </span>
        </div>
        <div className="au-lot-info">
          <b>{cardDef(l.cardId)?.name}</b>
          <small>
            {RANKS[l.rank].name} · продаёт {l.sellerNick}
          </small>
          <div className="au-price">
            <small>{l.bid > 0 ? `Ставка · ${l.bids}` : "Старт"}</small>
            <b>
              <Cur k="diamonds" size={18} /> {(l.bid || l.startPrice).toLocaleString("ru-RU")}
            </b>
            {l.bid > 0 ? <em>{lead ? "Вы лидируете" : l.bidderNick}</em> : null}
          </div>
          {mine ? (
            l.bids === 0 && l.status === "active" ? (
              <button type="button" className="sx-btn ghost" disabled={busy} onClick={() => void run(async () => { const r = await act("auction-cancel", { id: l.id }); toast(r.ok ? "Лот снят" : r.error, !r.ok); void load(); })}>
                Снять лот
              </button>
            ) : null
          ) : (
            <button
              type="button"
              className="sx-btn"
              disabled={left <= 0 || l.sellerNick === me || lead}
              onClick={() => {
                setBidFor(l);
                setAmount(l.minNext);
              }}
            >
              {lead ? "Ваша ставка" : l.sellerNick === me ? "Ваш лот" : <>Ставка от {l.minNext.toLocaleString("ru-RU")}</>}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <SecShell
      id="auction"
      kicker="Торговые ряды"
      title="Аукцион"
      onBack={onBack}
      onNav={onNav}
      aside={
        <div className="sx-seg au-tabs">
          {(
            [
              ["market", "Рынок"],
              ["mine", `Мои торги${active ? ` · ${active}` : ""}`],
              ["sell", "Выставить"],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" className={tab === v ? "on" : ""} onClick={() => setTab(v)}>
              {l}
            </button>
          ))}
        </div>
      }
    >
      {tab === "market" ? (
        <div className="gx-au">
          <aside className="au-filter">
            <label className="sx-search">
              <Ico name="search" size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Герой или аниме" />
            </label>
            <p className="sx-k">Редкость</p>
            <div className="au-ranks">
              {[-1, 0, 1, 2, 3, 4].map((r) => (
                <button key={r} type="button" className={rank === r ? "on" : ""} onClick={() => setRank(r)} style={{ "--rc": r < 0 ? "#7cc8ff" : RANKS[r].color } as CSSProperties}>
                  <i />
                  {r < 0 ? "Все" : RANKS[r].name}
                </button>
              ))}
            </div>
            <p className="sx-k">Сортировка</p>
            <div className="au-ranks">
              {(
                [
                  ["ending", "Скоро закончатся"],
                  ["new", "Новые"],
                  ["price", "Дешевле"],
                ] as const
              ).map(([v, l]) => (
                <button key={v} type="button" className={sort === v ? "on" : ""} onClick={() => setSort(v)}>
                  {l}
                </button>
              ))}
            </div>
          </aside>
          <div className="au-grid">
            {!data ? <p className="sx-empty">Загружаем лоты…</p> : null}
            {data && data.lots.length === 0 ? (
              <div className="au-empty">
                <Ico name="tag" size={40} />
                <b>На рынке пусто</b>
                <p>Выставьте свою карту первым — покупатели увидят её здесь.</p>
                <ul className="au-perks">
                  <li>Свою цену назначаете сами — от 1 алмаза</li>
                  <li>Комиссия всего 5%, только с успешной продажи</li>
                  <li>Поздняя ставка продлевает торги на 2 минуты</li>
                </ul>
                <div className="au-empty-btns">
                  <button type="button" className="sx-btn" onClick={() => setTab("sell")}>
                    Выставить карту
                  </button>
                  <button type="button" className="sx-btn ghost" onClick={() => setTab("mine")}>
                    Мои торги
                  </button>
                </div>
              </div>
            ) : null}
            {data?.lots.map((l) => lot(l))}
          </div>
        </div>
      ) : tab === "mine" ? (
        <div className="au-mine">
          {(
            [
              ["Мои лоты", data?.mine.selling ?? [], true],
              ["Мои ставки", data?.mine.bidding ?? [], false],
              ["Завершённые", data?.mine.closed ?? [], true],
            ] as const
          ).map(([t, list, mine]) => (
            <section key={t}>
              <p className="sx-k">
                {t} <span>{list.length}</span>
              </p>
              <div className="au-grid row">{list.length ? list.map((l) => lot(l, mine)) : <p className="sx-empty">Пусто</p>}</div>
            </section>
          ))}
        </div>
      ) : (
        <div className="au-sell">
          <div className="au-sell-stage">
            <div className="au-sell-card">
              {sellCard ? <GameCard cardId={sellCard.cardId} foil={sellCard.foil} level={sellCard.level} sizes="320px" live /> : <span>Выберите карту справа</span>}
              <i className="au-tag">
                <Cur k="diamonds" size={16} /> {price.toLocaleString("ru-RU")}
              </i>
            </div>
            <div className="au-sell-form">
              <h2>{sellCard ? cardDef(sellCard.cardId)?.name : "Новый лот"}</h2>
              <p className="sx-k">Стартовая цена</p>
              <div className="au-price-row">
                <input type="range" min={AUCTION.minPrice} max={5000} step={10} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
                <input type="number" min={AUCTION.minPrice} value={price} onChange={(e) => setPrice(Math.max(AUCTION.minPrice, Number(e.target.value) || 0))} />
              </div>
              <p className="sx-k">Срок торгов</p>
              <div className="au-hours">
                {HOURS.map((h) => (
                  <button key={h} type="button" className={hours === h ? "on" : ""} onClick={() => setHours(h)}>
                    {h} ч
                  </button>
                ))}
              </div>
              <p className="au-note">
                Получите минимум <b>{Math.floor(price * (1 - AUCTION.feePct / 100)).toLocaleString("ru-RU")}</b> алмазов после комиссии. Пока лот активен, карта заморожена. Лотов: {active} из {AUCTION.maxActive}.
              </p>
              <button type="button" className="sx-btn big" disabled={busy || !sellCard || active >= AUCTION.maxActive} onClick={() => void create()}>
                Выставить на {hours} ч
              </button>
            </div>
          </div>
          <CardDrawer cards={sellable} selected={sellId ? [sellId] : []} onPick={(c) => setSellId(c.id === sellId ? null : c.id)} rank={null} onRank={() => undefined} ranks={[]} title="Свободные карты" />
        </div>
      )}

      {bidFor ? (
        <div className="au-modal" onClick={() => setBidFor(null)}>
          <div className="au-modal-in" onClick={(e) => e.stopPropagation()} style={{ "--rc": RANKS[bidFor.rank].color } as CSSProperties}>
            <div className="au-modal-card">
              <GameCard cardId={bidFor.cardId} foil={bidFor.foil} level={bidFor.level} sizes="260px" live />
            </div>
            <div className="au-modal-form">
              <small>Ваша ставка</small>
              <h2>{cardDef(bidFor.cardId)?.name}</h2>
              <b className="au-amount">
                <Cur k="diamonds" size={26} /> {amount.toLocaleString("ru-RU")}
              </b>
              <div className="au-hours">
                {[0, 0.1, 0.25, 0.5].map((k) => (
                  <button key={k} type="button" className={amount === Math.ceil(bidFor.minNext * (1 + k)) ? "on" : ""} onClick={() => setAmount(Math.ceil(bidFor.minNext * (1 + k)))}>
                    {k ? `+${k * 100}%` : "Минимум"}
                  </button>
                ))}
              </div>
              <p className="au-note">На счёте {s?.wallet.diamonds.toLocaleString("ru-RU")} алмазов. Если ставку перебьют, алмазы сразу вернутся.</p>
              <div className="au-modal-btns">
                <button type="button" className="sx-btn ghost" onClick={() => setBidFor(null)}>
                  Отмена
                </button>
                <button type="button" className="sx-btn" disabled={busy || (s?.wallet.diamonds ?? 0) < amount} onClick={() => void bid()}>
                  Поставить
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </SecShell>
  );
}
