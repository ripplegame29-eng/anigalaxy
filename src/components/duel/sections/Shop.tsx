"use client";

import { CardBack } from "../CardBack";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { cardDef } from "@/lib/cards/catalog";
import { RANKS } from "@/lib/cards/config";
import { ARENAS, BACKS, dailyCards, lookFilter, type ShopCur, type ShopItem } from "@/lib/cards/duel-shop";
import { act, ensureLoaded, useCards, view } from "@/lib/cards/client";
import { GameCard } from "../../cards/GameCard";
import { ToastHost, toast, useBusy, useNow } from "../../cards/common";
import { CurArt, Ico } from "../../cards/icons";
import { readEquip, writeEquip, type Equip } from "../equip";
import { SecRail, SecShell, useIsMobile, type SecId } from "./Shell";
import { PacksStore } from "./Packs";

const CUR_NAME: Record<ShopCur, string> = { diamonds: "Алмазы", dust: "Пыль", packs: "Жетоны паков" };

export function Price({ cur, n, big }: { cur: ShopCur; n: number; big?: boolean }) {
  return (
    <span className={`shx-price${big ? " big" : ""}`}>
      <CurArt k={cur} size={big ? 26 : 20} />
      {n.toLocaleString("ru-RU")}
    </span>
  );
}

export function Wallet() {
  const { state: s } = useCards();
  if (!s) return null;
  const tiles: { k: ShopCur; v: number; hint: string }[] = [
    { k: "packs", v: s.wallet.packs, hint: `хватит на ${s.wallet.packs} ${s.wallet.packs === 1 ? "пак" : "пака"}` },
    { k: "diamonds", v: s.wallet.diamonds, hint: "карточки S и SS, поля" },
    { k: "dust", v: s.wallet.dust, hint: "карточки C и B, обложки" },
  ];
  return (
    <div className="shx-wallet">
      {tiles.map((t) => (
        <div key={t.k} className={`shx-cur ${t.k}`}>
          <CurArt k={t.k} size={40} />
          <span>
            <small>{CUR_NAME[t.k]}</small>
            <b>{t.v.toLocaleString("ru-RU")}</b>
            <em>{t.hint}</em>
          </span>
        </div>
      ))}
    </div>
  );
}

export function ShopPage({ onBack, onNav, initial = "packs" }: { onBack: () => void; onNav: (id: SecId) => void; initial?: "packs" | "cards" | "arena" | "back" }) {
  const { state: s } = useCards();
  const now = useNow(60_000);
  const [tab, setTab] = useState<"packs" | "cards" | "arena" | "back">(initial);
  const [owned, setOwned] = useState<string[]>([]);
  const [eq, setEq] = useState<Equip>({ arena: "arena-ice", back: "back-classic" });
  const [pick, setPick] = useState<string>("arena-crimson");
  const [pickBack, setPickBack] = useState<string>("back-sakura");
  const [busy, run] = useBusy();
  const mobile = useIsMobile(900);
  const cards = useMemo(() => dailyCards(now), [now]);
  useEffect(() => ensureLoaded(), []);
  useEffect(() => {
    for (const src of ["/duel/shop-board.webp?v=menu2", "/duel/shop-board-sub.webp?v=menu2"]) {
      const img = new Image();
      img.src = src;
    }
  }, []);
  const load = useCallback(async () => {
    const r = await view<{ owned: string[] }>("duel-shop");
    if (r.ok) setOwned(r.data.owned);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      void load();
      setEq(readEquip());
    }, 0);
    return () => clearTimeout(t);
  }, [load]);
  const has = (it: ShopItem) => it.price === 0 || owned.includes(it.id);
  const money = (cur: ShopCur) => (s ? (cur === "dust" ? s.wallet.dust : cur === "packs" ? s.wallet.packs : s.wallet.diamonds) : 0);
  const buy = (it: ShopItem) =>
    run(async () => {
      const r = await act<{ owned: string[] }>("duel-buy", { item: it.id });
      if (!r.ok) return toast(r.error, true);
      setOwned(r.result.owned);
      toast(it.kind === "card" ? `${it.name} — в коллекции` : `Куплено: ${it.name}`);
    });
  const equip = (it: ShopItem) => {
    const n = { ...eq, [it.kind === "arena" ? "arena" : "back"]: it.id } as Equip;
    setEq(n);
    writeEquip(n);
    toast(`Установлено: ${it.name}`);
  };
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  const leftH = Math.max(0, Math.floor((next.getTime() - now) / 3600_000));
  const leftM = Math.max(0, Math.floor(((next.getTime() - now) % 3600_000) / 60_000));

  const action = (it: ShopItem) => {
    const mine = has(it);
    const on = it.kind === "arena" ? eq.arena === it.id : it.kind === "back" ? eq.back === it.id : false;
    if (it.kind === "card")
      return (
        <button type="button" className="shx-buy" disabled={busy || mine || money(it.cur) < it.price} onClick={() => void buy(it)}>
          {mine ? (
            <>
              <Ico name="check" size={16} /> Куплено
            </>
          ) : (
            <Price cur={it.cur} n={it.price} />
          )}
        </button>
      );
    if (on)
      return (
        <button type="button" className="shx-buy on" disabled>
          <Ico name="check" size={16} /> Установлено
        </button>
      );
    if (mine)
      return (
        <button type="button" className="shx-buy eq" onClick={() => equip(it)}>
          Установить
        </button>
      );
    return (
      <button type="button" className="shx-buy" disabled={busy || money(it.cur) < it.price} onClick={() => void buy(it)}>
        <Price cur={it.cur} n={it.price} />
      </button>
    );
  };

  const arena = ARENAS.find((a) => a.id === pick)!;
  const back = BACKS.find((a) => a.id === pickBack)!;

  const tabsEl = (
    <div className="sx-seg shx-tabs">
      {(
        [
          ["packs", "Паки"],
          ["cards", "Карточки дня"],
          ["arena", "Боевые поля"],
          ["back", "Обложки карт"],
        ] as const
      ).map(([v, l]) => (
        <button key={v} type="button" className={tab === v ? "on" : ""} onClick={() => setTab(v)}>
          {l}
        </button>
      ))}
    </div>
  );

  const subEl =
    tab === "cards" ? (
      <section className={mobile ? "shx-pane shx-cards" : "shb-body shb-cards"}>
            <div className="shx-h">
              <div>
                <h2>Карточки дня</h2>
                <p>Каждый день новые герои. Каждую можно купить один раз — сразу попадает в коллекцию.</p>
              </div>
              <span className="shx-timer">
                <Ico name="clock" size={16} /> Обновление через {leftH} ч {leftM} мин
              </span>
            </div>
            <div className="shx-row">
              {cards.map((it, i) => {
                const d = cardDef(it.cardId!);
                const r = d ? RANKS[d.rank] : RANKS[0];
                return (
                  <article key={it.id} className={`shx-offer${has(it) ? " sold" : ""}`} style={{ "--rc": r.color, animationDelay: `${i * 0.07}s` } as CSSProperties}>
                    {it.tag ? <span className="shx-tag">{it.tag}</span> : null}
                    <div className="shx-offer-card">
                      <i className="shx-halo" />
                      <GameCard cardId={it.cardId!} stats live={(d?.rank ?? 0) >= 3} sizes="220px" />
                    </div>
                    <b>{it.name}</b>
                    <small>
                      {r.name} · {d?.series}
                    </small>
                    {action(it)}
                  </article>
                );
              })}
            </div>
          </section>
        ) : tab === "arena" ? (
          <section className={mobile ? "shx-pane shx-arena-wrap" : "shb-body shb-arena"}>
            <div className="shx-arena">
              <div className="shx-preview">
                { }
                <img src="/duel/arena.webp" alt="" style={{ filter: lookFilter(arena.look) }} />
                <div className="shx-preview-info">
                  {arena.tag ? <span className="shx-tag static">{arena.tag}</span> : null}
                  <h2>{arena.name}</h2>
                  <p>{arena.desc}</p>
                  {action(arena)}
                </div>
              </div>
              <div className="shx-thumbs">
                {ARENAS.map((a) => (
                  <button key={a.id} type="button" className={`shx-thumb${pick === a.id ? " on" : ""}`} onClick={() => setPick(a.id)}>
                    { }
                    <img src="/duel/arena.webp" alt="" style={{ filter: lookFilter(a.look) }} />
                    <span>
                      <b>{a.name}</b>
                      {eq.arena === a.id ? <em className="on">Установлено</em> : has(a) ? <em>Ваше</em> : <Price cur={a.cur} n={a.price} />}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <section className={mobile ? "shx-pane shx-backs" : "shb-body shb-backs"}>
            <div className="shx-back-stage">
              <div className="shx-back-big">
                <CardBack look={back.look} />
              </div>
              <div className="shx-back-info">
                {back.tag ? <span className="shx-tag static">{back.tag}</span> : null}
                <small>Обложка карт</small>
                <h2>{back.name}</h2>
                <p>Так соперник видит ваши карты в руке и колоде, а вы — карты при открытии паков в игре.</p>
                {action(back)}
              </div>
            </div>
            <div className="shx-back-row">
              {BACKS.map((b) => (
                <button key={b.id} type="button" className={`shx-back${pickBack === b.id ? " on" : ""}`} onClick={() => setPickBack(b.id)}>
                  <CardBack look={b.look} className="shx-back-card" />
                  <b>{b.name}</b>
                  {eq.back === b.id ? <em className="on">Установлена</em> : has(b) ? <em>Ваша</em> : <Price cur={b.cur} n={b.price} />}
                </button>
              ))}
            </div>
          </section>
        );

  if (mobile) {
    return (
      <SecShell id="shop" kicker="Лавка героев" title="Магазин" aside={tabsEl} onBack={onBack} onNav={onNav}>
        <div className="shx shx-mob">
          <Wallet />
          {!s ? <div className="shb-load">Загружаем магазин…</div> : tab === "packs" ? <PacksStore /> : subEl}
        </div>
      </SecShell>
    );
  }

  return (
    <div className={`shb shb-tab-${tab}${tab === "packs" ? "" : " shb-sub"}`}>
      <i className="shb-blur" aria-hidden />
      <div className="shb-stage">
        <i className="shb-snow s1" aria-hidden />
        <i className="shb-snow s2" aria-hidden />
        <SecRail id="shop" onBack={onBack} onNav={onNav} className="shb-rail" />
        <header className="shb-top">
          <span className="shb-title">
            <small>Лавка героев</small>
            <b>Магазин</b>
          </span>
          {tabsEl}
        </header>
        <div className="shb-wallet">
          <Wallet />
        </div>
        {!s ? <div className="shb-body shb-load">Загружаем магазин…</div> : tab === "packs" ? <PacksStore inBoard /> : subEl}
      </div>
      <ToastHost />
    </div>
  );
}
