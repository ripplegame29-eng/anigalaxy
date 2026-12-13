"use client";

import { BACKS } from "@/lib/cards/duel-shop";
import { CardBack } from "./CardBack";
import { readEquip } from "./equip";
import type { CSSProperties } from "react";
import { RANKS } from "@/lib/cards/config";
import { SPELL_COLOR } from "@/lib/cards/tactics";
import { GameCard } from "../cards/GameCard";
import { SkillGlyph } from "../cards/skillui";
import { Ico } from "../cards/icons";
import { KEYWORDS, type DuelCard } from "./engine";

/**
 * Карта боя: наша коллекционная карточка (рамка тира, арт, имя) и поверх —
 * Мана / атака / здоровье в кружках. Заклинания — отдельная рамка с символом эффекта.
 */
export function DuelCardView({
  card,
  size = "md",
  state,
  onClick,
  onHover,
  hidden,
}: {
  card: DuelCard;
  size?: "sm" | "md" | "lg" | "xl";
  state?: string;
  onClick?: () => void;
  onHover?: (c: DuelCard | null) => void;
  hidden?: boolean;
}) {
  if (hidden)
    return (
      <div className={`dc dc-${size} dc-back`} aria-hidden>
        <CardBack look={BACKS.find((b) => b.id === readEquip().back)?.look} />
      </div>
    );
  const rank = RANKS[card.rank];
  const hurt = card.hp < card.maxHp;
  const sp = card.spell;
  const color = sp ? SPELL_COLOR[Math.min(3, Math.max(0, card.rank - (card.rank >= 3 ? 1 : 0)))] : rank.color;
  return (
    <button
      type="button"
      data-uid={card.uid}
      className={`dc dc-${size} dc-r${card.rank}${sp ? " dc-spell" : ""}${card.ghost ? " dc-ghost" : ""}${card.poison ? " dc-poison" : ""} ${state ?? ""}`}
      style={{ "--rc": color } as CSSProperties}
      onClick={onClick}
      onMouseEnter={() => onHover?.(card)}
      onMouseLeave={() => onHover?.(null)}
    >
      {sp ? (
        <span className="dc-sp">
          <span className="dc-sp-glyph">
            <SkillGlyph fx={sp.fx} size={64} />
          </span>
          <span className="dc-sp-name">{card.name}</span>
          <span className="dc-sp-txt">{sp.desc}</span>
          <span className="dc-sp-tag">Заклинание</span>
        </span>
      ) : (
        <span className="dc-gc">
          <GameCard cardId={card.id} duel={{ cost: card.cost, atk: card.atk, hp: card.hp, hurt }} sizes="200px" />
        </span>
      )}
      {!sp && card.kw.length ? (
        <span className="dc-kw">
          {card.kw.map((k) => (
            <i key={k} title={KEYWORDS[k].name}>
              {KEYWORDS[k].icon}
            </i>
          ))}
        </span>
      ) : null}
      {sp ? (
        <b className="dc-sp-cost">
          <Ico name="bolt" size={12} />
          {card.cost}
        </b>
      ) : null}
      {card.shield ? <span className="dc-shieldfx" /> : null}
      {card.poison ? <i className="dc-poison-mark" title="Отравлен" /> : null}
    </button>
  );
}
