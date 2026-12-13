"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cardDef } from "@/lib/cards/catalog";
import { PACK, PACK_SETS, RANKS } from "@/lib/cards/config";
import { act, useCards } from "@/lib/cards/client";
import { ago, toast, useBusy, useNow } from "../../cards/common";
import { Cur, type CurKey } from "../../cards/icons";
import { PackOpen } from "./PackOpen";
import { duelLeagueOf } from "../paths";

interface PackResult {
  offers: string[];
  picked: number | null;
  chosen: { invId: number; cardId: string } | null;
  dustBack: number;
}
type Pay = "token" | "diamonds" | "dust";
const PAYS: { id: Pay; cur: CurKey; name: string }[] = [
  { id: "token", cur: "packs", name: "Жетоны" },
  { id: "diamonds", cur: "diamonds", name: "Алмазы" },
  { id: "dust", cur: "dust", name: "Пыль" },
];
/** Картинка набора: от одного пака до пирамиды из коробок */
function SetArt({ i }: { i: number }) {
  const P = "/cards/pack.webp?v=7";
  const FAN = "/cards/offers/2.webp?v=7";
  const BOX = "/cards/offers/3.webp?v=7";
  const imgs: string[] = i === 0 ? [P] : i === 1 ? [FAN] : i === 2 ? [BOX] : i === 3 ? [BOX, BOX] : [FAN, BOX, BOX, BOX];
  return (
    <div className={`pkx-art a${i}`} aria-hidden>
      {imgs.map((src, k) => (
         
        <img key={k} src={src} alt="" draggable={false} style={{ "--k": k } as CSSProperties} />
      ))}
    </div>
  );
}

/** Витрина паков (вкладка «Паки» в магазине). inBoard — рендер прямо внутрь общей сцены .shb-stage */
export function PacksStore({ board, inBoard }: { board?: { rail: ReactNode; top: ReactNode; wallet: ReactNode }; inBoard?: boolean } = {}) {
  const { state: s } = useCards();
  const now = useNow(30_000);
  const [pay, setPay] = useState<Pay>("token");
  const [b, setB] = useState(0);
  const [phase, setPhase] = useState<"idle" | "shake" | "burst">("idle");
  const [opening, setOpening] = useState<{ cards: string[]; pick: boolean; fresh: string[]; title: string; packs: number; intro: boolean } | null>(null);
  const [busy, run] = useBusy();
  const [keep, setKeep] = useState<string[] | null>(null);
  if (!s) return null;
  const w = s.wallet;
  const pending = s.pending;
  const calc = (i: number) => {
    const st = PACK_SETS[i];
    const e: Pay = pay === "token" && w.packs < st.pay ? "diamonds" : pay;
    const cst = e === "token" ? st.pay : e === "diamonds" ? PACK.diamonds * st.pay : PACK.dust * st.pay;
    const hv = e === "token" ? w.packs : e === "diamonds" ? w.diamonds : w.dust;
    return { st, eff: e, cost: cst, why: pending ? "Сначала выберите карту" : hv < cst ? `Не хватает ${(cst - hv).toLocaleString("ru-RU")}` : "" };
  };
  const cur = calc(b);
  const epicLeft = Math.max(0, PACK.pityEpic - w.pityEpic);
  const legLeft = Math.max(0, PACK.pityLegend - w.pityLegend);
  const feed = [...s.pulls.today, ...s.pulls.yesterday].filter((p) => p.rank >= 2).slice(0, 14);

  const open = (i = b) =>
    run(async () => {
      const { st: bundle, eff, why } = calc(i);
      if (why) return toast(why, true);
      setB(i);
      setPhase("shake");
      const had = new Set(s.inventory.map((x) => x.cardId));
      const quick = bundle.n > 1;
      const r = await act<{ results: PackResult[]; pending: string[] | null }>("open", { count: bundle.n, pay: eff, quick });
      setPhase("idle");
      if (!r.ok) return toast(r.error, true);
      const got = r.result.results.filter((x) => x.chosen).map((x) => x.chosen!.cardId);
      const top = [...got].sort((p, q) => (cardDef(q)?.rank ?? 0) - (cardDef(p)?.rank ?? 0)).slice(0, 12);
      const title = `Пак «Зимняя сказка»${bundle.n > 1 ? ` ×${bundle.n}` : ""}`;
      if (r.result.pending?.length) {
        const ids = r.result.pending;
        setOpening({ cards: ids, pick: true, fresh: ids.filter((x) => !had.has(x)), title, packs: bundle.n, intro: true });
      } else if (top.length) {
        // лучшие карты в центре ряда, чтобы взгляд падал на них
        const mid: string[] = [];
        top.forEach((id, k) => (k % 2 ? mid.push(id) : mid.unshift(id)));
        setOpening({ cards: top.length <= 6 ? mid : top, pick: false, fresh: top.filter((x) => !had.has(x)), title, packs: bundle.n, intro: true });
      }
      if (got.length > 12) toast(`Остальные ${got.length - 12} героев уже в коллекции`);
      const dust = r.result.results.reduce((a, x) => a + x.dustBack, 0);
      if (dust) toast(`Дубли превращены в пыль: +${dust}`);
    });

  const choose = async (i: number): Promise<boolean> => {
    // держим сцену открытой, даже если выбор продолжается после перезагрузки страницы
    if (!opening && pending) setKeep(pending);
    const r = await act<PackResult>("pick", { index: i });
    if (!r.ok) {
      toast(r.error, true);
      return false;
    }
    if (r.result.dustBack) toast(`Остальные карты превратились в пыль: +${r.result.dustBack}`);
    return true;
  };

  const scene = opening ? (
    <PackOpen key="open" {...opening} backId={duelLeagueOf(s.wallet.rating).id} onPick={choose} onClose={() => setOpening(null)} />
  ) : (keep ?? (busy ? null : pending)) ? (
    <PackOpen key="resume" backId={duelLeagueOf(s.wallet.rating).id} cards={(keep ?? pending)!} pick fresh={[]} title="Выбор карты из пака" intro={false} onPick={choose} onClose={() => setKeep(null)} />
  ) : null;

  const sel = PACK_SETS[b];
  const boardBody = (
    <>
      <div className="shb-pack">
        <i className="shb-aura" aria-hidden />
        <div className={`pkx-pack ${phase}`} key={b}>
          <SetArt i={b} />
        </div>
      </div>
      <div className="shb-ctl">
        <div className="shb-pay">
          {PAYS.map((p) => (
            <button key={p.id} type="button" className={cur.eff === p.id ? "on" : ""} onClick={() => setPay(p.id)}>
              <Cur k={p.cur} size={15} />
              {p.name}
            </button>
          ))}
        </div>
        <button type="button" className="shb-open" disabled={busy || phase !== "idle" || !!cur.why} onClick={() => void open(b)}>
          <span>
            <Cur k={PAYS.find((p) => p.id === cur.eff)!.cur} size={18} /> {cur.cost.toLocaleString("ru-RU")}
          </span>
          <small>{cur.why ? cur.why : sel.n === 1 ? "Открыть пак" : `Открыть ${sel.n} паков`}</small>
        </button>
        <p className="shb-pity">
          <span style={{ "--rc": RANKS[2].color } as CSSProperties}>
            Эпическая через <b>{epicLeft}</b>
          </span>
          <span style={{ "--rc": RANKS[3].color } as CSSProperties}>
            Легендарная через <b>{legLeft}</b>
          </span>
        </p>
      </div>
      {PACK_SETS.map((x, i) => {
        const c = calc(i);
        const pct = x.gift ? Math.round((x.gift / x.pay) * 100) : 0;
        return (
          <div
            key={x.n}
            role="button"
            tabIndex={0}
            className={`shb-slot s${i}${i === b ? " on" : ""}`}
            onClick={() => setB(i)}
            onKeyDown={(e) => e.key === "Enter" && setB(i)}
          >
            {i === PACK_SETS.length - 1 ? <em className="shb-best">Выгоднее всего</em> : null}
            <div className="shb-slot-art">
              <SetArt i={i} />
            </div>
            <b className="shb-slot-name">{x.name}</b>
            <p className="shb-slot-n">
              <strong>{x.n}</strong> {x.n === 1 ? "пак" : "паков"}
              {x.gift ? <u>+{pct}%</u> : null}
            </p>
            <button
              type="button"
              className="shb-slot-buy"
              disabled={busy || phase !== "idle" || !!c.why}
              title={c.why || "Открыть"}
              onClick={(e) => {
                e.stopPropagation();
                void open(i);
              }}
            >
              <Cur k={PAYS.find((p) => p.id === c.eff)!.cur} size={14} /> {c.cost.toLocaleString("ru-RU")}
            </button>
          </div>
        );
      })}
    </>
  );
  const modals = (
    <>
      {scene}
    </>
  );

  if (inBoard)
    return (
      <>
        {boardBody}
        {typeof document !== "undefined" ? createPortal(modals, document.body) : modals}
      </>
    );

  if (board)
    return (
      <div className="shb">
        <i className="shb-blur" aria-hidden />
        <div className="shb-stage">
          <i className="shb-snow s1" aria-hidden />
          <i className="shb-snow s2" aria-hidden />
          <nav className="shb-rail" aria-label="Разделы">{board.rail}</nav>
          <header className="shb-top">{board.top}</header>
          <div className="shb-wallet">{board.wallet}</div>
          {boardBody}
        </div>
        {modals}
      </div>
    );
  return (
    <>
      <div className="pks">
        <section className="pks-hero">
          <i className="pks-snow" aria-hidden />
          <div className="pks-hero-l">
            <span className="pks-kick">Зимняя сказка · паки героев</span>
            <h2>Откройте новых героев</h2>
            <p>В каждом паке 5 карт. В одиночном паке вы сами выбираете 1 карту из 3, дубли превращаются в пыль.</p>
            <div className="pks-pity">
              {[
                { name: "Эпическая", left: epicLeft, max: PACK.pityEpic, r: 2 },
                { name: "Легендарная", left: legLeft, max: PACK.pityLegend, r: 3 },
              ].map((g) => (
                <div key={g.name} className="pkx-ring" style={{ "--rc": RANKS[g.r].color, "--p": `${((g.max - g.left) / g.max) * 100}` } as CSSProperties}>
                  <i />
                  <span>
                    <b>{g.left}</b>
                    <small>паков</small>
                  </span>
                  <em>
                    {g.name}
                    <small>гарантирована не позже</small>
                  </em>
                </div>
              ))}
            </div>
            <ul className="pks-odds">
              {PACK.weights.map((v, i) => (
                <li key={i} style={{ "--rc": RANKS[i].color } as CSSProperties}>
                  <i />
                  {RANKS[i].name}
                  <b>{String(v / 10).replace(".", ",")}%</b>
                </li>
              ))}
            </ul>
          </div>
          <div className="pks-hero-c">
            <i className="pks-aura" aria-hidden />
            <div className={`pkx-pack ${phase}`} key={b}>
              <i className="pkx-glow" />
              <SetArt i={b} />
            </div>
          </div>
          <div className="pks-hero-r">
            <small className="pks-k">Выбран набор</small>
            <b className="pks-name">{sel.name}</b>
            <p className="pks-n">
              <strong>{sel.n}</strong> {sel.n === 1 ? "пак" : "паков"}
              {sel.gift ? <em>+{sel.gift} в подарок</em> : null}
            </p>
            <div className="pks-pay">
              {PAYS.map((p) => (
                <button key={p.id} type="button" className={cur.eff === p.id ? "on" : ""} onClick={() => setPay(p.id)}>
                  <Cur k={p.cur} size={16} />
                  {p.name}
                </button>
              ))}
            </div>
            <button type="button" className="pks-open" disabled={busy || phase !== "idle" || !!cur.why} onClick={() => void open(b)}>
              <span>
                <Cur k={PAYS.find((p) => p.id === cur.eff)!.cur} size={20} /> {cur.cost.toLocaleString("ru-RU")}
              </span>
              <small>{cur.why ? cur.why : sel.n === 1 ? "Открыть пак" : `Открыть ${sel.n} паков`}</small>
            </button>
          </div>
        </section>

        <section className="pks-sets">
          <div className="pks-h">
            <b>Наборы паков</b>
            <small>Платите за часть — остальное в подарок</small>
          </div>
          <div className="pkx-sets-row">
            {PACK_SETS.map((x, i) => {
              const c = calc(i);
              const pct = x.gift ? Math.round((x.gift / x.pay) * 100) : 0;
              return (
                <div key={x.n} role="button" tabIndex={0} className={`pkx-set${i === b ? " on" : ""}${i === PACK_SETS.length - 1 ? " best" : ""}`} onClick={() => setB(i)} onKeyDown={(e) => e.key === "Enter" && setB(i)}>
                  {i === PACK_SETS.length - 1 ? <em className="pkx-best">Выгоднее всего</em> : null}
                  <div className="pkx-set-stage">
                    <i className="pkx-cone" />
                    <SetArt i={i} />
                    <i className="pkx-floor" />
                  </div>
                  <b className="pkx-set-name">{x.name}</b>
                  <p className="pkx-set-n">
                    <strong>{x.n}</strong> {x.n === 1 ? "пак" : "паков"}
                  </p>
                  <div className="pkx-set-chips">
                    {x.gift ? (
                      <span>
                        +{x.gift} в подарок <u>+{pct}%</u>
                      </span>
                    ) : (
                      <span className="mute">{x.n === 1 ? "Выбор 1 из 3 карт" : "Без скидки"}</span>
                    )}
                    {x.legend ? <span className="leg">Легендарная ×{x.legend}</span> : null}
                  </div>
                  <button
                    type="button"
                    className="pkx-set-buy"
                    disabled={busy || phase !== "idle" || !!c.why}
                    onClick={(e) => {
                      e.stopPropagation();
                      void open(i);
                    }}
                  >
                    <Cur k={PAYS.find((p) => p.id === c.eff)!.cur} size={16} /> {c.cost.toLocaleString("ru-RU")}
                    <small>{c.why ? c.why : "Открыть"}</small>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="pks-feed">
          <div className="pks-h">
            <b>Находки игроков</b>
            <small>Эпические карты и выше за сегодня</small>
          </div>
          {feed.length === 0 ? (
            <p className="pks-empty">Пока тихо — откройте пак и станьте первым в ленте</p>
          ) : (
            <div className="pks-feed-row">
              {feed.map((p, i) => {
                const d = cardDef(p.cardId);
                return (
                  <div key={i} className="pkx-find" style={{ "--rc": RANKS[p.rank].color } as CSSProperties}>
                    { }
                    <img src={`/api/cards/art/${p.cardId}?w=96`} alt="" />
                    <span>
                      <b>{d?.name}</b>
                      <small>
                        {p.nick} · {ago(p.at, now)}
                      </small>
                    </span>
                    <em>{RANKS[p.rank].short}</em>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {scene}
    </>
  );
}
