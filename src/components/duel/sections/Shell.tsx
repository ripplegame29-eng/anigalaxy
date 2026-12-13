"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CATALOG, cardDef } from "@/lib/cards/catalog";
import { RANKS } from "@/lib/cards/config";
import { ensureLoaded, useCards, type CardsState, type InvCard } from "@/lib/cards/client";
import { GameCard } from "../../cards/GameCard";
import { ToastHost } from "../../cards/common";
import { Cur, Ico, TabIco } from "../../cards/icons";
import "./sections.css";

export type SecId = "packs" | "forge" | "sharpen" | "campaign" | "raid" | "auction" | "trade" | "collection" | "progress" | "season" | "tiers" | "shop";
export const SEC_DESC: Record<SecId, string> = {"packs": "Откройте паки и найдите новых героев", "forge": "Объединяйте лишние карты в новые той же ступени", "sharpen": "Повышайте уровень карт — растут характеристики", "campaign": "Пройдите путь через миры и заберите награды", "raid": "Нанесите боссу как можно больше урона за бой", "auction": "Покупайте и продавайте карты других игроков", "trade": "Меняйтесь картами с друзьями", "collection": "Все 499 героев — какие уже ваши", "progress": "Уровень коллекционера и достижения", "season": "Награды сезона «Зимняя сказка»", "tiers": "Кто сильнее — рейтинг героев по силе", "shop": "Паки героев, карточки дня, боевые поля и обложки карт"};

/** Короткие факты раздела — чипы под заголовком: [значение, подпись] */
export const SEC_TIPS: Record<SecId, [string, string][]> = {
  packs: [["5 карт", "в каждом паке"], ["Легенда", "гарантирована в наборах"], ["до +25", "паков в подарок"]],
  forge: [["5 → 1", "карты одной ступени"], ["Пыль", "за лишние дубли"], ["Шанс", "растёт с числом карт"]],
  sharpen: [["Уровни", "повышают статы"], ["Пыль", "расходуется на заточку"], ["Дубли", "дают опыт карте"]],
  campaign: [["15 этапов", "в каждом мире"], ["Награды", "за первое прохождение"], ["Боссы", "каждые 5 этапов"]],
  raid: [["1 босс", "на неделю"], ["3 попытки", "в сутки"], ["Топ урона", "получает награды"]],
  auction: [["5%", "комиссия с продажи"], ["2 мин", "продление при поздней ставке"], ["Сразу", "возврат перебитой ставки"]],
  trade: [["8 слотов", "в одном обмене"], ["Подарки", "с сообщением другу"], ["Безопасно", "обе стороны подтверждают"]],
  collection: [["499", "героев в альбоме"], ["Серии", "дают бонусы за сбор"], ["Фильтры", "по тиру и аниме"]],
  progress: [["Уровень", "коллекционера"], ["Задания", "обновляются каждую неделю"], ["Серия", "входов даёт бонусы"]],
  season: [["Награды", "за лигу и место"], ["Рамки", "для аватара"], ["Сброс", "в конце сезона"]],
  tiers: [["C → SS", "тиры по силе героев"], ["Рейтинг", "по результатам боёв"], ["Мета", "меняется каждую неделю"]],
  shop: [["Паки", "5 карт в каждом"], ["до +25", "паков в подарок"], ["Карты дня", "обновляются раз в сутки"]],
};

export const SEC_LIST: { id: SecId; name: string; tint: string }[] = [
  { id: "forge", name: "Кузница", tint: "#ff8a3d" },
  { id: "sharpen", name: "Заточка", tint: "#ffd36b" },
  { id: "campaign", name: "Кампания", tint: "#7cc8ff" },
  { id: "raid", name: "Рейд", tint: "#ff4d6d" },
  { id: "auction", name: "Аукцион", tint: "#3ddc9a" },
  { id: "trade", name: "Обмен", tint: "#7cc8ff" },
  { id: "collection", name: "Альбом", tint: "#b46bff" },
  { id: "progress", name: "Прогресс", tint: "#ffc24a" },
  { id: "season", name: "Сезон", tint: "#9fd0ff" },
  { id: "tiers", name: "Тир-лист", tint: "#e6ecff" },
  { id: "shop", name: "Магазин", tint: "#ffd36b" },
];

export function SecIcon({ id, size = 20 }: { id: SecId; size?: number }) {
  if (id === "campaign") return <Ico name="flag" size={size} />;
  if (id === "raid") return <Ico name="skull" size={size} />;
  if (id === "shop") return <Ico name="gift" size={size} />;
  return <TabIco id={id} size={size} />;
}

export function useIsMobile(max = 900) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${max}px)`);
    const upd = () => setM(mq.matches);
    upd();
    mq.addEventListener("change", upd);
    return () => mq.removeEventListener("change", upd);
  }, [max]);
  return m;
}

export function SecRail({
  id,
  onBack,
  onNav,
  className = "sx-rail",
}: {
  id: SecId;
  onBack: () => void;
  onNav: (id: SecId) => void;
  className?: string;
}) {
  const navRef = useRef<HTMLElement>(null);
  const mobile = useIsMobile(900);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>(".on")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [id]);

  if (mobile && className === "sx-rail") {
    const baseQuick: SecId[] = ["shop", "forge", "campaign", "season"];
    const quickIds: SecId[] = baseQuick.includes(id) ? baseQuick : ["shop", "forge", "campaign", id];
    const quickItems = quickIds.map((qid) => SEC_LIST.find((x) => x.id === qid)!);
    return (
      <>
        <nav className="sx-mnav" aria-label="Разделы">
          <button type="button" className="sx-mnav-back" onClick={onBack}>
            <Ico name="left" size={19} />
            <span>Лобби</span>
          </button>
          {quickItems.map((x) => (
            <button
              key={x.id}
              type="button"
              className={x.id === id && !sheet ? "on" : ""}
              onClick={() => {
                setSheet(false);
                onNav(x.id);
              }}
              style={{ "--t": x.tint } as CSSProperties}
            >
              <SecIcon id={x.id} size={19} />
              <span>{x.name}</span>
            </button>
          ))}
          <button type="button" className={sheet ? "on" : ""} onClick={() => setSheet((v) => !v)}>
            <Ico name="grid" size={19} />
            <span>Меню</span>
          </button>
        </nav>
        {sheet
          ? createPortal(
              <div className="sx-msheet-bg" onClick={() => setSheet(false)}>
                <div className="sx-msheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Все разделы">
                  <div className="sx-msheet-h">
                    <b>Разделы игры</b>
                    <button type="button" onClick={() => setSheet(false)} aria-label="Закрыть">
                      <Ico name="close" size={18} />
                    </button>
                  </div>
                  <div className="sx-msheet-grid">
                    {SEC_LIST.map((x) => (
                      <button
                        key={x.id}
                        type="button"
                        className={x.id === id ? "on" : ""}
                        style={{ "--t": x.tint } as CSSProperties}
                        onClick={() => {
                          setSheet(false);
                          onNav(x.id);
                        }}
                      >
                        <i>
                          <SecIcon id={x.id} size={22} />
                        </i>
                        <span>{x.name}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="sx-msheet-lobby"
                    onClick={() => {
                      setSheet(false);
                      onBack();
                    }}
                  >
                    <Ico name="left" size={18} /> Вернуться в лобби
                  </button>
                </div>
              </div>,
              document.body,
            )
          : null}
      </>
    );
  }

  return (
    <nav ref={navRef} className={className} aria-label="Разделы">
      <button type="button" className="sx-rail-back" onClick={onBack} title="В лобби" aria-label="В лобби">
        <Ico name="left" size={20} />
      </button>
      {SEC_LIST.map((x) => (
        <button
          key={x.id}
          type="button"
          className={x.id === id ? "on" : ""}
          onClick={() => onNav(x.id)}
          style={{ "--t": x.tint } as CSSProperties}
          title={x.name}
        >
          <SecIcon id={x.id} size={20} />
          <span>{x.name}</span>
        </button>
      ))}
    </nav>
  );
}

/** Каркас страницы раздела: фон в цвет раздела, шапка с валютами, боковое меню разделов */
export function SecShell({
  id,
  kicker,
  title,
  onBack,
  onNav,
  children,
  aside,
  board,
}: {
  board?: "forge" | "sharpen" | "campaign";
  id: SecId;
  kicker: string;
  title: string;
  onBack: () => void;
  onNav: (id: SecId) => void;
  children: ReactNode;
  aside?: ReactNode;
}) {
  const { state: s } = useCards();
  useEffect(() => ensureLoaded(), []);
  const tint = SEC_LIST.find((x) => x.id === id)?.tint ?? "#3b82f6";
  const mobile = useIsMobile(900);
  const useBoard = !!board && !mobile;
  const [kx, ky] = useBoardScale(useBoard);
  const art = board ? `url("/duel/board-${board}.webp?v=up")` : undefined;
  const main = (
    <div className="sx-main">
      <header className="sx-head">
        <span className="sx-head-ico">
          <SecIcon id={id} size={22} />
        </span>
        <div className="sx-head-t">
          <small>{kicker}</small>
          <h1>{title}</h1>
          <p>{SEC_DESC[id]}</p>
          <div className="sx-tips">
            {SEC_TIPS[id].slice(0, aside ? 2 : 3).map(([a, b]) => (
              <span key={a}>
                <i />
                <b>{a}</b> {b}
              </span>
            ))}
          </div>
        </div>
        {aside}
        {s ? (
          <div className="sx-wallet">
            <span title="Алмазы">
              <Cur k="diamonds" size={18} />
              {s.wallet.diamonds.toLocaleString("ru-RU")}
            </span>
            <span title="Пыль">
              <Cur k="dust" size={18} />
              {s.wallet.dust.toLocaleString("ru-RU")}
            </span>
            <span title="Жетоны паков">
              <Cur k="packs" size={18} />
              {s.wallet.packs}
            </span>
          </div>
        ) : null}
      </header>
      {s ? children : <div className="sx-load">Загружаем вашу коллекцию…</div>}
    </div>
  );
  if (useBoard)
    return (
      <div className={`gx-sx sxb sxb-${board} sx-${id}`} style={{ "--tint": tint, "--kx": kx, "--ky": ky } as CSSProperties}>
        <i className="sxb-blur" style={{ backgroundImage: art }} aria-hidden />
        <div className="sxb-stage" style={{ backgroundImage: art } as CSSProperties}>
          <i className="sxb-snow" aria-hidden />
          {main}
        </div>
        <div className="sxb-rail-box">
          <SecRail id={id} onBack={onBack} onNav={onNav} className="shb-rail" />
        </div>
        <ToastHost />
      </div>
    );
  return (
    <div
      className={`gx-sx sx-${id}${board ? ` sx-mob-board sxb-m-${board}` : ""}`}
      style={{ "--tint": tint, ...(board ? { "--mob-art": art } : {}) } as CSSProperties}
    >
      <div className="sx-bg" aria-hidden />
      <SecRail id={id} onBack={onBack} onNav={onNav} />
      {main}
      <ToastHost />
    </div>
  );
}

/** Масштаб арт-доски: макет 1920×1080 заполняет окно на широкоформатных экранах без пустых полос по бокам */
function useBoardScale(on: boolean) {
  const [k, setK] = useState<[number, number]>([1, 1]);
  useEffect(() => {
    if (!on) return;
    const f = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const base = Math.min(vw / 1920, vh / 1080);
      const aspect = vw / Math.max(1, vh);
      if (aspect >= 1.55 && aspect <= 2.25) setK([vw / 1920, vh / 1080]);
      else setK([base, base]);
    };
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, [on]);
  return k;
}

export const rankOf = (c: InvCard) => cardDef(c.cardId)?.rank ?? 0;
export const freeCard = (c: InvCard) => !c.locked && !c.listed && c.evo === 0;

/** Ящик карт игрока: фильтр по тиру, поиск, выбор */
export function CardDrawer({
  cards,
  selected,
  onPick,
  ranks = [0, 1, 2, 3, 4],
  rank,
  onRank,
  title = "Ваши карты",
  empty = "Подходящих карт нет",
  badge,
}: {
  cards: InvCard[];
  selected: number[];
  onPick: (c: InvCard) => void;
  ranks?: number[];
  rank: number | null;
  onRank?: (r: number | null) => void;
  title?: string;
  empty?: string;
  badge?: (c: InvCard) => ReactNode;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return cards
      .filter((c) => (rank === null || rankOf(c) === rank) && (!ql || `${cardDef(c.cardId)?.name} ${cardDef(c.cardId)?.series}`.toLowerCase().includes(ql)))
      .sort((a, b) => rankOf(b) - rankOf(a) || b.level - a.level);
  }, [cards, rank, q]);
  return (
    <aside className="sx-drawer">
      <div className="sx-drawer-h">
        <b>{title}</b>
        <span>{list.length}</span>
      </div>
      <label className="sx-search">
        <Ico name="search" size={16} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя или аниме" />
      </label>
      {onRank ? (
        <div className="sx-ranks">
          {ranks.length > 1 ? (
            <button type="button" className={rank === null ? "on" : ""} onClick={() => onRank(null)}>
              Все
            </button>
          ) : null}
          {ranks.map((r) => (
            <button key={r} type="button" className={rank === r ? "on" : ""} onClick={() => onRank(r)} style={{ "--rc": RANKS[r].color } as CSSProperties}>
              {RANKS[r].short}
            </button>
          ))}
        </div>
      ) : null}
      <div className="sx-drawer-grid">
        {list.length === 0 ? <p className="sx-empty">{empty}</p> : null}
        {list.slice(0, 160).map((c) => (
          <button key={c.id} type="button" className={`sx-cell${selected.includes(c.id) ? " sel" : ""}`} onClick={() => onPick(c)}>
            <GameCard cardId={c.cardId} foil={c.foil} level={c.level} evo={c.evo} stats={false} sizes="120px" locked={c.locked} />
            {selected.includes(c.id) ? (
              <i className="sx-check">
                <Ico name="check" size={14} />
              </i>
            ) : null}
            {badge?.(c)}
          </button>
        ))}
      </div>
    </aside>
  );
}

/** Показ полученных карт: рубашки вылетают и переворачиваются по клику */
export function RevealCards({ title, cards, onClose }: { title: string; cards: { cardId: string; foil?: boolean; level?: number; evo?: number }[]; onClose: () => void }) {
  const [up, setUp] = useState<number[]>([]);
  const all = up.length >= cards.length;
  return (
    <div className="sx-reveal" role="dialog" aria-label={title}>
      <div className="sx-reveal-rays" aria-hidden />
      <h2>{title}</h2>
      <div className="sx-reveal-row">
        {cards.map((c, i) => {
          const r = cardDef(c.cardId)?.rank ?? 0;
          const open = up.includes(i);
          return (
            <div key={i} className={`sx-rv r${r}${open ? " up" : ""}`} style={{ animationDelay: `${i * 0.08}s`, "--rc": RANKS[r].color } as CSSProperties}>
              <div role="button" tabIndex={0} className="sx-rv-in" onClick={() => setUp((x) => (x.includes(i) ? x : [...x, i]))} onKeyDown={() => setUp((x) => (x.includes(i) ? x : [...x, i]))}>
                <span className="sx-rv-back">
                  { }
                  <img src="/cards/backs/rare.webp" alt="" draggable={false} />
                </span>
                <span className="sx-rv-front">
                  <GameCard cardId={c.cardId} foil={c.foil} level={c.level} evo={c.evo} stats={false} live sizes="240px" />
                </span>
              </div>
              {open ? <em>{RANKS[r].name}</em> : null}
            </div>
          );
        })}
      </div>
      <div className="sx-reveal-f">
        {all ? null : (
          <button type="button" className="sx-btn ghost" onClick={() => setUp(cards.map((_, i) => i))}>
            Открыть все
          </button>
        )}
        <button type="button" className="sx-btn" onClick={onClose} disabled={!all}>
          {all ? "Забрать" : "Нажмите на карты"}
        </button>
      </div>
    </div>
  );
}

export const catalogSize = (s: CardsState) => CATALOG.length - s.hidden.length;
