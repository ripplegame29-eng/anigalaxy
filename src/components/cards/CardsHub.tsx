"use client";

import Link from "next/link";
import { useMemo } from "react";
import { CATALOG } from "@/lib/cards/catalog";
import { RANKS } from "@/lib/cards/config";
import type { CardsState } from "@/lib/cards/client";
import { GameCard } from "./GameCard";
import { fmt } from "./common";
import "../../app/cards-hub.css";

const byId = new Map(CATALOG.map((c) => [c.id, c]));

/** Верх страницы карточек: паки, игра «Битва вселенных», лучшие карты коллекции */
export function CardsHub({ s, onTab }: { s: CardsState; onTab: (t: "packs" | "collection") => void }) {
  const { uniq, best } = useMemo(() => {
    const seen = new Map<string, { id: string; rank: number; foil: boolean }>();
    for (const c of s.inventory) {
      const d = byId.get(c.cardId);
      if (!d) continue;
      const prev = seen.get(c.cardId);
      if (!prev || (c.foil && !prev.foil)) seen.set(c.cardId, { id: c.cardId, rank: d.rank, foil: c.foil });
    }
    const all = [...seen.values()].sort((a, b) => b.rank - a.rank);
    return { uniq: all.length, best: all.slice(0, 6) };
  }, [s.inventory]);
  const total = CATALOG.length - s.hidden.length;
  const pct = Math.max(1, Math.round((uniq / total) * 100));
  const top = best[0] ? RANKS[best[0].rank] : null;

  return (
    <section className="ch">
      <div className="ch-banners">
        <article className="ch-ban ch-ban--packs">
          <div className="ch-ban-txt">
            <small>Собирать</small>
            <h2>Паки</h2>
            <p>{s.wallet.packs > 0 ? `В запасе ${fmt(s.wallet.packs)} ${plural(s.wallet.packs)} — откройте и найдите новых героев.` : "Паки закончились — заберите бесплатный или купите в магазине."}</p>
            <button type="button" className="ch-btn ghost" onClick={() => onTab("packs")}>
              <PackIco /> Открыть
            </button>
          </div>
          { }
          <img className="ch-ban-pack" src="/cards/pack.webp?v=7" alt="" />
        </article>

        <article className="ch-ban ch-ban--game">
          <div className="ch-ban-txt">
            <small>
              Играть · <b>Бета</b>
            </small>
            <h2>Хроники Бесконечности</h2>
            <p>Карточная дуэль нашими героями: пути, приёмы, рейтинг и задания с паками в награду.</p>
            <Link href="/cards/duel" className="ch-btn pri">
              <SwordsIco /> Играть <span aria-hidden>→</span>
            </Link>
          </div>
          <div className="ch-ban-fan" aria-hidden>
            <img className="ch-ban-mascot" src="/images/daily-mascot-hd.png" alt="" />
          </div>
        </article>
      </div>

      <div className="ch-coll">
        <div className="ch-coll-main">
          <div className="ch-coll-h">
            <h2>
              <GridIco /> Моя коллекция
            </h2>
            <div className="ch-coll-links">
              <button type="button" onClick={() => onTab("collection")}>
                <GridIco /> Весь альбом
              </button>
            </div>
          </div>
          <div className="ch-coll-stat">
            <div className="ch-coll-num">
              <b>{fmt(uniq)}</b>
              <span>/ {fmt(total)}</span>
              <em>{pct}%</em>
              <i>
                <i style={{ width: `${pct}%` }} />
              </i>
            </div>
            {top ? (
              <span className="ch-coll-top">
                Высшая <b style={{ color: top.color }}>{top.name}</b>
              </span>
            ) : null}
          </div>
          <div className="ch-coll-row">
            {best.map((c) => (
              <div key={c.id} className="ch-coll-c">
                <GameCard cardId={c.id} foil={c.foil} stats={false} sizes="160px" onClick={() => onTab("collection")} />
                <b>{byId.get(c.id)?.name}</b>
                <small style={{ color: RANKS[c.rank].color }}>{RANKS[c.rank].name}</small>
              </div>
            ))}
            {uniq > best.length ? (
              <button type="button" className="ch-coll-more" onClick={() => onTab("collection")}>
                <b>+{fmt(uniq - best.length)}</b>
                <span>Весь альбом →</span>
              </button>
            ) : null}
          </div>
        </div>

        <aside className="ch-stock">
          <p className="ch-stock-k">Паки</p>
          <div className="ch-stock-row">
            { }
            <img src="/cards/pack.webp?v=7" alt="" />
            <span>
              <b>Бесплатный пак</b>
              <small>{s.dailyReady ? "Готов — заберите" : "Возвращайтесь завтра"}</small>
            </span>
          </div>
          <div className="ch-stock-row">
            { }
            <img src="/cards/pack.webp?v=7" alt="" />
            <span>
              <b>За задания</b>
              <small>
                Закройте задания дня · {s.missions.filter((m) => m.claimed).length} из {s.missions.length}
              </small>
            </span>
          </div>
          <div className="ch-stock-mine">
            <span>
              <PackIco /> Мой запас
            </span>
            <b>{fmt(s.wallet.packs)}</b>
          </div>
          <button type="button" className="ch-btn pri wide" onClick={() => onTab("packs")}>
            Открыть пак
          </button>
        </aside>
      </div>
    </section>
  );
}

function plural(n: number): string {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? "пак" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "пака" : "паков";
}

const sv = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
function PackIco() {
  return (
    <svg {...sv} width="18" height="18" aria-hidden>
      <path d="M12 3 20 7.5v9L12 21 4 16.5v-9z" />
      <path d="M4 7.5 12 12l8-4.5M12 12v9" />
    </svg>
  );
}
function SwordsIco() {
  return (
    <svg {...sv} width="18" height="18" aria-hidden>
      <path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5 14 2h3v3l-4.5 4.5M5 14l-2 2 3 3 2-2M3 21l2-2" />
    </svg>
  );
}
function GridIco() {
  return (
    <svg {...sv} width="20" height="20" aria-hidden>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  );
}
