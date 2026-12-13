"use client";

import { useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { CATALOG_SIZE, cardDef } from "@/lib/cards/catalog";
import { CLASSES, ELEMENTS, RANKS } from "@/lib/cards/config";
import { hasArt } from "@/lib/cards/client";
import { ELEMENT_ICON, Ico } from "./icons";
import { ornSvg } from "./card-orn";

const EL_COLOR: Record<string, string> = {
  fire: "#ff6a3d",
  water: "#3aa0ff",
  wind: "#4fdca8",
  earth: "#d49b4f",
  light: "#ffe27a",
  dark: "#a073ff",
};

export interface GameCardProps {
  cardId: string;
  foil?: boolean;
  level?: number;
  selected?: boolean;
  dim?: boolean;
  locked?: boolean;
  /** Подпись-счётчик в углу, например «×3» */
  count?: number;
  /** Показать характеристики */
  stats?: boolean;
  /** Статы дуэли «Битва вселенных»: Ки, атака, здоровье — выводятся в той же плашке */
  duel?: { cost: number; atk: number; hp: number; hurt?: boolean; buff?: boolean };
  /** Оживить арт (эпические и выше): дыхание, блики, частицы */
  live?: boolean;
  /** Ступень пробуждения (0..2) */
  evo?: number;
  /** Подсказка браузеру, какой ширины карта на экране (для выбора уменьшенного арта) */
  sizes?: string;
  /** Закрыть арт (неоткрытая карта в альбоме) */
  unknown?: boolean;
  onClick?: () => void;
  className?: string;
  children?: ReactNode;
}

/** Эмблема ранга: у каждого ранга собственный силуэт */
export function RankMark({ rank }: { rank: number }) {
  const shapes = [
    <circle key="c" cx="8" cy="8" r="4.5" />,
    <path key="r" d="M8 2l5 3v6l-5 3-5-3V5z" />,
    <path key="e" d="M8 1.5l2 3.5 4 .6-2.9 2.9.7 4L8 10.5 4.2 12.5l.7-4L2 5.6 6 5z" />,
    <path key="l" d="M8 1l1.8 4.2L14.5 6l-3.4 3 1 4.5L8 11.2 3.9 13.5l1-4.5L1.5 6l4.7-.8z M8 4.4v4" />,
    <path key="m" d="M1.5 12.5L2.5 5l3 3L8 2.5 10.5 8l3-3 1 7.5z" />,
  ];
  return (
    <svg className="gc-mark" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      {shapes[rank] ?? shapes[0]}
    </svg>
  );
}

/** Карточка персонажа: арт + рамка ранга + плашка имени. Размер задаёт родитель (ширина). */
export function GameCard({ cardId, foil, level = 1, selected, dim, locked, count, stats = true, duel, unknown, live, evo = 0, sizes = "(max-width: 640px) 46vw, 240px", onClick, className = "", children }: GameCardProps) {
  const def = cardDef(cardId);
  // Арт пробуем загрузить всегда: список артов на клиенте мог устареть, а битый файл
  // тогда превращается в заглушку с инициалами, а не в пустую рамку
  const [artFailed, setArtFailed] = useState<string | null>(null);
  // Сбой загрузки (перезапуск сервера, таймаут) часто разовый: сначала две повторные попытки
  const [retry, setRetry] = useState<{ id: string; n: number }>({ id: "", n: 0 });
  if (!def) return null;
  const tries = retry.id === def.id ? retry.n : 0;
  const rank = RANKS[def.rank];
  const el = ELEMENTS[def.element];
  const style = { "--gc-c": rank.color, "--gc-el": EL_COLOR[def.element] } as CSSProperties;
  const initials = def.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  const Tag = onClick ? "button" : "div";
  // Голография для эпических и выше: блик следует за курсором
  const holo = !unknown && def.rank >= 2;
  const onHolo = holo
    ? (e: PointerEvent<HTMLElement>) => {
        const el = e.currentTarget, r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.setProperty("--hx", `${(x * 100).toFixed(1)}%`);
        el.style.setProperty("--hy", `${(y * 100).toFixed(1)}%`);
        el.style.setProperty("--ha", "1");
      }
    : undefined;
  const offHolo = holo ? (e: PointerEvent<HTMLElement>) => e.currentTarget.style.setProperty("--ha", "0") : undefined;
  // Размер имени подбираем по длине: длинные имена идут в две строки помельче
  const nl = def.name.length;
  const nameStyle = { fontSize: `${nl > 13 ? Math.max(5.8, Math.min(8.6, 118 / (nl * 0.72))) : Math.max(7.2, Math.min(12.6, 70 / (nl * 0.72)))}cqw` } as CSSProperties;
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      onPointerMove={onHolo}
      onPointerLeave={offHolo}
      className={`gc gc-${rank.key} ${foil ? "gc-foil-on" : ""} ${selected ? "gc-sel" : ""} ${dim ? "gc-dim" : ""} ${unknown ? "gc-unknown" : ""} ${live && def.rank >= 2 ? "gc-live" : ""} ${evo > 0 ? `gc-evo gc-evo${evo}` : ""} ${className}`}
      style={style}
      aria-label={unknown ? "Неизвестная карта" : `${def.name}, ${rank.name}${foil ? ", анимированная" : ""}${evo > 0 ? `, пробуждение ${evo}` : ""}`}
    >
      <div className="gc-art">
        {(hasArt(def.id) || artFailed !== def.id) && !unknown && artFailed !== def.id ? (
          <img
            key={tries}
            src={tries ? `/api/cards/art/${def.id}?r=${tries}` : `/api/cards/art/${def.id}`}
            srcSet={tries ? undefined : `/api/cards/art/${def.id}?w=320 320w, /api/cards/art/${def.id}?w=480 480w, /api/cards/art/${def.id}?w=720 720w, /api/cards/art/${def.id} 1000w`}
            sizes={tries ? undefined : sizes}
            decoding="async"
            alt=""
            loading="lazy"
            draggable={false}
            onError={() => {
              if (tries < 2) window.setTimeout(() => setRetry({ id: def.id, n: tries + 1 }), 800 * (tries + 1));
              else setArtFailed(def.id);
            }}
          />
        ) : (
          <div className="gc-ph" aria-hidden>
            <span>{unknown ? "?" : initials}</span>
          </div>
        )}
      </div>
      <div className="gc-deco" aria-hidden />
      <div className="gc-ring" aria-hidden />
      <svg className="gc-frame" viewBox="0 0 1000 1462" preserveAspectRatio="none" aria-hidden dangerouslySetInnerHTML={{ __html: ornSvg(def.rank) }} />
      {!unknown && (
        <>
          <div className="gc-top">
            <span className="gc-num">
              {String(def.num).padStart(3, "0")}
              <small>/ {CATALOG_SIZE}</small>
            </span>
            <span className="gc-tr">
              <span className="gc-el" title={el.name}>
                <Ico name={ELEMENT_ICON[def.element]} size={14} />
              </span>
            </span>
          </div>
          <div className="gc-plate">
            <b style={nameStyle} className={nl > 13 ? "gc-long" : undefined}>
              {def.name}
            </b>
            <small>{def.series}</small>
            {duel ? (
              <div className="gc-stats gc-stats-duel">
                <span className="gd-ki">
                  <Ico name="bolt" size={12} />
                  {duel.cost}
                </span>
                <span className={duel.buff ? "gd-up" : undefined}>
                  <Ico name="sword" size={12} />
                  {duel.atk}
                </span>
                <span className={duel.hurt ? "gd-hurt" : undefined}>
                  <Ico name="heart" size={12} />
                  {duel.hp}
                </span>
              </div>
            ) : stats ? (
              <div className="gc-stats">
                <span>
                  <Ico name="sword" size={12} />
                  {def.atk}
                </span>
                <span>
                  <Ico name="shield" size={12} />
                  {def.def}
                </span>
                <span>
                  <Ico name="heart" size={12} />
                  {def.hp}
                </span>
              </div>
            ) : (
              <div className="gc-bar">
                <span>
                  {CLASSES[def.cls].name} · {el.name}
                </span>
                <span className="gc-bar-r">
                  <span className="gc-dots" aria-hidden>
                    {Array.from({ length: [1, 2, 3, 5, 7][def.rank] }).map((_, i) => (
                      <i key={i} />
                    ))}
                  </span>
                  {rank.name}
                </span>
              </div>
            )}
          </div>
          <div className="gc-tier" aria-hidden>
            <i />
            <span>
              {rank.short} · {rank.name}
            </span>
            <i />
          </div>
          {level > 1 && <div className="gc-lv">+{level - 1}</div>}
          {foil && <div className="gc-foil" aria-hidden />}
          {holo && <div className="gc-holo" aria-hidden />}
          {evo > 0 && (
            <>
              <div className="gc-aura" aria-hidden />
              <div className="gc-evo-mark" aria-hidden title={`Пробуждение ${evo}`}>
                {Array.from({ length: evo }).map((_, i) => (
                  <Ico key={i} name="star" size={11} />
                ))}
              </div>
            </>
          )}
        </>
      )}
      {locked && <div className="gc-lock" aria-hidden>
          <Ico name="lock" size={14} />
        </div>}
      {count && count > 1 ? <div className="gc-count">×{count}</div> : null}
      {children}
    </Tag>
  );
}
