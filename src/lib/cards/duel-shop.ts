/**
 * Магазин «Битвы вселенных»: карточки дня, боевые поля и обложки карт.
 * Общий каталог для сервера и браузера: цены и состав одинаковые с обеих сторон.
 */

import { CATALOG } from "./catalog";

export type ShopCur = "diamonds" | "dust" | "packs";

export interface ShopItem {
  id: string;
  kind: "card" | "arena" | "back";
  name: string;
  cur: ShopCur;
  price: number;
  /** Карточка: id героя из каталога */
  cardId?: string;
  /** Обложка/поле: оттенок поверх базового арта */
  look?: { hue: number; sat: number; bright: number; sepia?: number };
  tag?: string;
  desc?: string;
}

/** Цена карточки дня по тиру: младшие — за пыль, старшие — за алмазы */
export const CARD_PRICE: { cur: ShopCur; price: number }[] = [
  { cur: "dust", price: 120 },
  { cur: "dust", price: 320 },
  { cur: "diamonds", price: 180 },
  { cur: "diamonds", price: 650 },
  { cur: "diamonds", price: 2400 },
];

export const ARENAS: ShopItem[] = [
  { id: "arena-ice", kind: "arena", name: "Ледяной зал", cur: "diamonds", price: 0, look: { hue: 0, sat: 1, bright: 1 }, tag: "Стартовое", desc: "Застывшие кристаллы и синее пламя." },
  { id: "arena-crimson", kind: "arena", name: "Багровый храм", cur: "diamonds", price: 900, look: { hue: 135, sat: 1.25, bright: 0.92 }, desc: "Пламя проклятий заливает плиты алым." },
  { id: "arena-jade", kind: "arena", name: "Нефритовый сад", cur: "diamonds", price: 900, look: { hue: -85, sat: 1.1, bright: 0.95 }, desc: "Тихий сад духов и зелёные огни." },
  { id: "arena-amethyst", kind: "arena", name: "Аметистовая ночь", cur: "diamonds", price: 1200, look: { hue: 45, sat: 1.2, bright: 0.9 }, desc: "Фиолетовые звёзды над древним кругом." },
  { id: "arena-gold", kind: "arena", name: "Золотой трон", cur: "diamonds", price: 2500, look: { hue: 0, sat: 1.3, bright: 1.05, sepia: 0.85 }, tag: "Премиум", desc: "Зал чемпионов. Видят оба игрока." },
  { id: "arena-void", kind: "arena", name: "Бездна", cur: "dust", price: 3000, look: { hue: 190, sat: 0.4, bright: 0.65 }, desc: "Арена без света — только для смелых." },
];

export const BACKS: ShopItem[] = [
  { id: "back-classic", kind: "back", name: "Классика", cur: "diamonds", price: 0, look: { hue: 0, sat: 1, bright: 1 }, tag: "Стартовая" },
  { id: "back-sakura", kind: "back", name: "Сакура", cur: "dust", price: 800, look: { hue: 105, sat: 1.15, bright: 1.05 } },
  { id: "back-emerald", kind: "back", name: "Изумруд", cur: "dust", price: 800, look: { hue: -80, sat: 1.1, bright: 1 } },
  { id: "back-amethyst", kind: "back", name: "Аметист", cur: "diamonds", price: 350, look: { hue: 40, sat: 1.2, bright: 1 } },
  { id: "back-inferno", kind: "back", name: "Инферно", cur: "diamonds", price: 600, look: { hue: 160, sat: 1.4, bright: 0.95 } },
  { id: "back-gold", kind: "back", name: "Золото чемпиона", cur: "diamonds", price: 1500, look: { hue: 0, sat: 1.3, bright: 1.1, sepia: 0.85 }, tag: "Премиум" },
];

/** Ключ дня (UTC): карточки дня меняются раз в сутки */
export const dayKey = (now = Date.now()): string => new Date(now).toISOString().slice(0, 10);

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Шесть карточек дня: по одной из C, B, A, две S и шанс SS */
export function dailyCards(now = Date.now()): ShopItem[] {
  const day = dayKey(now);
  const rnd = seeded([...day].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const plan = [0, 1, 2, 2, 3, rnd() < 0.5 ? 4 : 3];
  const used = new Set<string>();
  return plan.map((rank) => {
    const pool = CATALOG.filter((c) => c.rank === rank && !used.has(c.id));
    const c = pool[Math.floor(rnd() * pool.length)];
    used.add(c.id);
    const p = CARD_PRICE[rank];
    return { id: `card:${c.id}:${day}`, kind: "card", name: c.name, cur: p.cur, price: p.price, cardId: c.id, tag: rank >= 4 ? "Редкость дня" : undefined };
  });
}

export function shopItem(id: string, now = Date.now()): ShopItem | undefined {
  return [...ARENAS, ...BACKS, ...dailyCards(now)].find((x) => x.id === id);
}

export const lookFilter = (l?: ShopItem["look"]): string =>
  l ? `${l.sepia ? `sepia(${l.sepia}) ` : ""}hue-rotate(${l.hue}deg) saturate(${l.sat}) brightness(${l.bright})` : "none";
