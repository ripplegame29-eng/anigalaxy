"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { cardDef } from "@/lib/cards/catalog";
import { RANKS } from "@/lib/cards/config";
import { GameCard } from "../cards/GameCard";
import { Svg } from "./Svg";
import { HERO_HP, type Duel } from "./engine";

/** Число, которое плавно набегает до значения */
function useCount(to: number, delay: number, ms = 1000) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    let t0 = 0;
    const step = (t: number) => {
      if (!t0) t0 = t;
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    const tm = window.setTimeout(() => {
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      window.clearTimeout(tm);
      cancelAnimationFrame(raf);
    };
  }, [to, delay, ms]);
  return v;
}

function Stat({ label, value, i, hot }: { label: string; value: number; i: number; hot?: boolean }) {
  const v = useCount(value, 900 + i * 120);
  return (
    <div className={`dvr-stat${hot ? " hot" : ""}`} style={{ "--i": i } as CSSProperties}>
      <b>{v.toLocaleString("ru-RU")}</b>
      <span>{label}</span>
    </div>
  );
}

/** Экран итога боя: крупный заголовок на мазке, плитки статов, большая карта героя */
export function Result({ d, best, again, exit, exitLabel, againLabel, sub }: { d: Duel; best: number; again: () => void; exit: () => void; exitLabel: string; againLabel: string; sub: string }) {
  const raid = d.mode === "raid";
  const win = !raid && d.winner === "me";
  const title = raid ? "Рейд окончен" : win ? "Победа" : "Поражение";
  const dealt = Math.max(0, d.foeMaxHp - Math.max(0, d.foe.hp));
  const taken = Math.max(0, HERO_HP - Math.max(0, d.me.hp));
  const [bestHit] = useState(best);
  const def = cardDef(d.me.heroCard);
  const rank = RANKS[def?.rank ?? 0];
  return (
    <div className={`dvr ${raid ? "raid" : win ? "win" : "lose"}`} style={{ "--rc": rank.color } as CSSProperties}>
      <div className="dvr-bg" aria-hidden />
      <div className="dvr-vig" aria-hidden />
      {win ? <div className="dvr-rays" aria-hidden /> : null}
      <div className="dvr-main">
        <small className="dvr-k">
          <i /> Итог боя
        </small>
        <h1 className="dvr-title" aria-label={title}>
          <svg className="dvr-brush" viewBox="0 0 900 220" preserveAspectRatio="none" aria-hidden>
            <path d="M14 78C60 22 190 38 310 28 480 14 660 34 806 24 866 20 892 52 886 98 882 142 894 178 852 198 700 216 520 192 360 206 220 218 110 206 42 192 8 178 20 122 14 78Z" />
          </svg>
          <span className="dvr-chars" aria-hidden>
            {[...title].map((ch, i) => (
              <span key={i} style={{ "--i": i } as CSSProperties}>
                {ch === " " ? " " : ch}
              </span>
            ))}
          </span>
        </h1>
        <p className="dvr-sub">{sub}</p>
        <div className="dvr-stats">
          <Stat label={raid ? "Урон по боссу" : "Урон"} value={dealt} i={0} hot={raid} />
          <Stat label="Ходы" value={Math.min(d.turn, d.mode === "raid" ? d.turnLimit || d.turn : d.turn)} i={1} />
          <Stat label="Лучший удар" value={bestHit} i={2} />
          <Stat label="Получено" value={taken} i={3} />
        </div>
        <div className="dvr-btns">
          <button type="button" className="dvr-go" onClick={again}>
            <Svg name="swords" size={18} /> {againLabel}
          </button>
          <button type="button" className="dvr-ghost" onClick={exit}>
            {exitLabel}
          </button>
        </div>
      </div>
      <div className="dvr-cardw" aria-hidden>
        <div className="dvr-card">
          <i className="dvr-glow" />
          <GameCard cardId={d.me.heroCard} stats={false} sizes="460px" live />
        </div>
      </div>
    </div>
  );
}
