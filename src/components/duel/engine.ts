/**
 * «Битва вселенных» (прототип): правила боя в духе коллекционных карточных
 * игр — Мана как плата за карты, герои с запасом здоровья, персонажи на столе.
 *
 * Чистая логика без React: состояние → действие → новое состояние + события
 * для анимаций. Карты — из нашего каталога; стоимость и статы считаются из
 * ранга и боевых статов каталога детерминированно.
 */

import { CATALOG, type CardDef } from "@/lib/cards/catalog";
import { RANKS, type CardClass } from "@/lib/cards/config";
import { TACTICS, type Tactic } from "@/lib/cards/tactics";
import { ultOf } from "@/lib/cards/skills";
import type { SkillFx } from "@/lib/cards/skills";

/** Эффект заклинания в дуэли (упрощение «карт боя» из основного режима) */
export type SpellEff =
  | { k: "dmg"; n: number; aoe: boolean; heal?: number }
  | { k: "heal"; n: number }
  | { k: "shield"; all: boolean }
  | { k: "buff"; n: number; all: boolean }
  | { k: "draw"; n: number }
  | { k: "ki"; n: number }
  | { k: "ult"; n: number };

export interface DuelSpell {
  id: string;
  desc: string;
  fx: SkillFx;
  eff: SpellEff;
}

/** Шкала ульты героя: копится от атак, заклинаний и потерь */
export const ULT_MAX = 5;

export type Keyword = "first" | "taunt" | "charge" | "bolt" | "heal" | "shield";

export const KEYWORDS: Record<Keyword, { name: string; short: string; text: string; icon: string }> = {
  first: { name: "Первый удар", short: "бьёт первым", text: "Атакуя, бьёт первым: если цель погибла от удара, ответного урона нет.", icon: "⚔" },
  taunt: { name: "Страж", short: "закрывает героя", text: "Пока Страж на столе, соперник обязан атаковать его, а не героя.", icon: "🛡" },
  charge: { name: "Рывок", short: "атакует сразу", text: "Может атаковать в тот же ход, когда выложен.", icon: "»" },
  bolt: { name: "Клич: удар", short: "2 урона при выходе", text: "Выходя на стол, наносит 2 урона случайному персонажу соперника.", icon: "✦" },
  heal: { name: "Клич: лечение", short: "+3 здоровья герою", text: "Выходя на стол, восстанавливает вашему герою 3 здоровья.", icon: "✚" },
  shield: { name: "Щит", short: "гасит первый удар", text: "Первый полученный урон полностью поглощается щитом.", icon: "◈" },
};

export interface DuelCard {
  uid: string;
  id: string;
  name: string;
  series: string;
  rank: number;
  cost: number;
  atk: number;
  hp: number;
  maxHp: number;
  kw: Keyword[];
  /** Может атаковать в этом ходу */
  ready: boolean;
  shield: boolean;
  cls: CardClass;
  /** Есть у карт-заклинаний: тогда это не персонаж */
  spell?: DuelSpell;
  /** Призрак некроманта: временный 1/1, после гибели не восстаёт */
  ghost?: boolean;
  /** Отравление: столько урона в начале хода владельца */
  poison?: number;
}

export interface Side {
  name: string;
  /** Приём героя: тип и использован ли в этом ходу */
  power: import("./paths").PowerKind;
  powerUsed: boolean;
  path: string;
  heroCard: string;
  hp: number;
  ki: number;
  maxKi: number;
  deck: DuelCard[];
  hand: DuelCard[];
  board: DuelCard[];
  fatigue: number;
  /** Заряд ульты 0…ULT_MAX */
  ult: number;
  heroCls: CardClass;
  /** Путь героя: включает пассивную механику */
  pathId: string;
  /** Погибшие персонажи (для некроманта) */
  grave: DuelCard[];
  /** Призрак уже поднимался в этом ходу */
  raised: boolean;
}

export interface Duel {
  turn: number;
  active: "me" | "foe";
  me: Side;
  foe: Side;
  winner: "me" | "foe" | null;
  phase: "mulligan" | "play" | "over";
  log: string[];
  /** Режим боя: обычный, кампания или рейд */
  mode: "normal" | "campaign" | "raid";
  /** Рейд: бой длится столько ходов, счёт — урон по боссу */
  turnLimit: number;
  /** Стартовое здоровье противника (для подсчёта урона) */
  foeMaxHp: number;
}

export interface DuelOpts {
  mode?: "normal" | "campaign" | "raid";
  foeHero?: string;
  foePath?: string;
  foeHp?: number;
  turnLimit?: number;
}

export type FxEvent =
  | { t: "play"; side: "me" | "foe"; uid: string }
  | { t: "attack"; from: string; to: string }
  | { t: "dmg"; target: string; n: number }
  | { t: "heal"; target: string; n: number }
  | { t: "death"; uid: string }
  | { t: "shield"; uid: string }
  | { t: "draw"; side: "me" | "foe" }
  | { t: "turn"; side: "me" | "foe"; turn: number }
  | { t: "spell"; side: "me" | "foe"; name: string; fx: SkillFx }
  | { t: "ult"; side: "me" | "foe"; name: string; hero: string }
  | { t: "summon"; side: "me" | "foe"; name: string };

export const HERO_HP = 25;
export const MAX_BOARD = 7;
export const MAX_HAND = 9;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Стоимость/статы карты из ранга: C 1–2, B 2–4, A 3–5, S 5–7, SS 7–9 */
export function statsOf(def: CardDef): { cost: number; atk: number; hp: number; kw: Keyword[] } {
  const h = hash(def.id);
  const ranges: [number, number][] = [[1, 2], [2, 4], [3, 5], [5, 7], [7, 9]];
  const [lo, hi] = ranges[def.rank];
  const cost = lo + (h % (hi - lo + 1));
  // бюджет статов растёт со стоимостью, у высоких рангов — бонус
  const budget = cost * 2 + 1 + (def.rank >= 3 ? 1 : 0);
  const ratio = def.atk / Math.max(1, def.atk + def.hp / 4);
  let atk = Math.max(1, Math.round(budget * Math.min(0.7, Math.max(0.3, ratio))));
  let hp = Math.max(1, budget - atk);
  const kw: Keyword[] = [];
  if (def.cls === "assassin") kw.push("first");
  if (def.cls === "tank") {
    kw.push("taunt");
    hp += 1;
    atk = Math.max(1, atk - 1);
  }
  if (def.cls === "warrior" && cost <= 4) kw.push("charge");
  if (def.cls === "mage") kw.push("bolt");
  if (def.cls === "support") kw.push("heal");
  if (def.rank >= 3 && h % 3 === 0) kw.push("shield");
  return { cost, atk, hp, kw };
}

let uidSeq = 0;
export function makeCard(def: CardDef): DuelCard {
  const s = statsOf(def);
  return {
    uid: `c${++uidSeq}`,
    id: def.id,
    name: def.name,
    series: def.series,
    rank: def.rank,
    cost: s.cost,
    atk: s.atk,
    hp: s.hp,
    maxHp: s.hp,
    kw: s.kw,
    ready: false,
    shield: s.kw.includes("shield"),
    cls: def.cls,
  };
}

/** Перевод «карты боя» основного режима в заклинание дуэли */
function spellEff(t: Tactic): SpellEff {
  const op = t.ops[0];
  switch (op.k) {
    case "dmg":
      return op.to === "foes" ? { k: "dmg", n: Math.max(1, Math.round(op.p * 2)), aoe: true } : { k: "dmg", n: Math.max(2, Math.round(op.p * 3 * (op.hits ?? 1))), aoe: false };
    case "drain":
      return { k: "dmg", n: Math.max(2, Math.round(op.p * 3)), aoe: false, heal: 2 };
    case "burn":
      return { k: "dmg", n: 1, aoe: true };
    case "heal":
      return { k: "heal", n: Math.max(3, Math.round(op.pct * 25)) };
    case "revive":
      return { k: "heal", n: 6 };
    case "shield":
      return { k: "shield", all: op.to === "allies" };
    case "taunt":
      return { k: "shield", all: false };
    case "atkUp":
      return { k: "buff", n: op.to === "allies" ? 1 : 2, all: op.to === "allies" };
    case "amp":
    case "crit":
      return { k: "buff", n: 2, all: false };
    case "draw":
      return { k: "draw", n: op.n };
    case "mana":
      return { k: "ki", n: op.n };
    case "energy":
    case "cdreset":
      return { k: "ult", n: 2 };
    default:
      return { k: "draw", n: 1 };
  }
}

export function effText(e: SpellEff): string {
  switch (e.k) {
    case "dmg":
      return e.aoe ? `${e.n} урона всем персонажам врага` : `${e.n} урона врагу${e.heal ? `, герою +${e.heal} здоровья` : ""}`;
    case "heal":
      return `Восстанавливает герою ${e.n} здоровья`;
    case "shield":
      return e.all ? "Щит всем вашим персонажам" : "Щит самому сильному вашему персонажу";
    case "buff":
      return e.all ? `+${e.n} к атаке всем вашим персонажам` : `+${e.n} к атаке вашему персонажу`;
    case "draw":
      return `Возьмите ${e.n} ${e.n === 1 ? "карту" : "карты"}`;
    case "ki":
      return `+${e.n} маны в этом ходу`;
    case "ult":
      return `+${e.n} к шкале ульты`;
  }
}

export function makeSpell(t: Tactic): DuelCard {
  const eff = spellEff(t);
  return {
    uid: `c${++uidSeq}`,
    id: t.id,
    name: t.name,
    series: "Заклинание",
    rank: Math.min(4, t.rank + (t.rank >= 2 ? 1 : 0)),
    cost: Math.min(7, Math.max(0, t.cost)),
    atk: 0,
    hp: 0,
    maxHp: 0,
    kw: [],
    ready: false,
    shield: false,
    cls: "mage",
    spell: { id: t.id, desc: effText(eff), fx: t.fx, eff },
  };
}

/** Ульта героя по его классу: имя — из основного режима, эффект — дуэльный */
export const ULT_EFFECT: Record<CardClass, string> = {
  warrior: "3 урона всем персонажам врага",
  mage: "4 урона герою врага и 2 — всем его персонажам",
  tank: "Щит и +2 здоровья всем вашим персонажам",
  assassin: "Уничтожает самого сильного персонажа врага",
  support: "Герою +8 здоровья, вашим персонажам +1 к атаке",
};
export const ultName = (heroId: string, cls: CardClass) => ultOf(heroId, cls).name;

/** Колода из 20 карт: кривая стоимости как у живой колоды */
export function randomDeck(seed: number): DuelCard[] {
  const byRank = [0, 1, 2, 3, 4].map((r) => CATALOG.filter((c) => c.rank === r));
  const plan = [5, 5, 4, 1, 1];
  let s = seed >>> 0 || 1;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const out: DuelCard[] = [];
  plan.forEach((n, r) => {
    const pool = [...byRank[r]];
    for (let i = 0; i < n && pool.length; i++) out.push(makeCard(pool.splice(Math.floor(rnd() * pool.length), 1)[0]));
  });
  const spells = TACTICS.filter((t) => t.cost <= 7 && t.id !== "c-coin");
  for (let i = 0; i < 4 && spells.length; i++) out.push(makeSpell(spells.splice(Math.floor(rnd() * spells.length), 1)[0]));
  return shuffle(out, rnd);
}

function shuffle<T>(a: T[], rnd: () => number = Math.random): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export const rankShort = (r: number) => RANKS[r].short;

const FOE_PATHS = ["fighter", "guard", "mage", "shadow", "villain", "poison", "necro", "idol"];
const FOE_POWER: Record<string, import("./paths").PowerKind> = { fighter: "dmg", bolt: "buff", guard: "shield", mage: "dmg", genius: "draw", shadow: "buff", villain: "dmg", poison: "poison", necro: "raise", idol: "heal" };
const FOE_NAME: Record<string, string> = { fighter: "Боец", bolt: "Молния", guard: "Страж", mage: "Маг", genius: "Гений", shadow: "Тень", villain: "Злодей", poison: "Яд", necro: "Некромант", idol: "Кумир" };

export function newDuel(myName: string, path?: { id: string; name: string; power: { kind: import("./paths").PowerKind }; art: string }, opts: DuelOpts = {}): Duel {
  const seed = Date.now();
  const meDeck = randomDeck(seed);
  const foeDeck = randomDeck(seed ^ 0x9e3779b9);
  const heroes = CATALOG.filter((c) => c.rank >= 3);
  const myHero = heroes[seed % heroes.length];
  const foeHero = (opts.foeHero && CATALOG.find((c) => c.id === opts.foeHero)) || heroes[(seed >> 3) % heroes.length];
  const me: Side = { name: myName, power: path?.power.kind ?? "buff", powerUsed: false, path: path ? `Путь: ${path.name}` : "Путь бойца", heroCard: path?.art ?? myHero.id, hp: HERO_HP, ki: 0, maxKi: 0, deck: meDeck.slice(3), hand: meDeck.slice(0, 3), board: [], fatigue: 0, ult: 0, heroCls: (CATALOG.find((c) => c.id === (path?.art ?? myHero.id)) ?? myHero).cls, pathId: path?.id ?? "fighter", grave: [], raised: false };
  const foe: Side = { name: foeHero.name, power: "dmg", powerUsed: false, path: "Путь соперника", heroCard: foeHero.id, hp: HERO_HP, ki: 0, maxKi: 0, deck: foeDeck.slice(4), hand: foeDeck.slice(0, 4), board: [], fatigue: 0, ult: 0, heroCls: foeHero.cls, pathId: FOE_PATHS[seed % FOE_PATHS.length], grave: [], raised: false };
  if (opts.foePath) foe.pathId = opts.foePath;
  if (opts.foeHp) foe.hp = opts.foeHp;
  foe.power = FOE_POWER[foe.pathId] ?? "dmg";
  foe.path = `Путь: ${FOE_NAME[foe.pathId]}`;
  return { turn: 0, active: "me", me, foe, winner: null, phase: "mulligan", log: [], mode: opts.mode ?? "normal", turnLimit: opts.turnLimit ?? 0, foeMaxHp: foe.hp };
}

const clone = (d: Duel): Duel => structuredClone(d);

/** Замена карт стартовой руки и начало первого хода */
export function mulligan(d0: Duel, replace: string[]): { d: Duel; fx: FxEvent[] } {
  const d = clone(d0);
  const keep = d.me.hand.filter((c) => !replace.includes(c.uid));
  const back = d.me.hand.filter((c) => replace.includes(c.uid));
  d.me.deck = shuffle([...d.me.deck, ...back]);
  d.me.hand = [...keep, ...d.me.deck.splice(0, back.length)];
  d.phase = "play";
  return startTurn(d, "me");
}

function draw(d: Duel, who: "me" | "foe", fx: FxEvent[]) {
  const s = d[who];
  const c = s.deck.shift();
  if (!c) {
    s.fatigue += 1;
    s.hp -= s.fatigue;
    fx.push({ t: "dmg", target: `hero-${who}`, n: s.fatigue });
    return;
  }
  if (s.hand.length >= MAX_HAND) return; // карта сгорает
  s.hand.push(c);
  fx.push({ t: "draw", side: who });
}

function startTurn(d: Duel, who: "me" | "foe"): { d: Duel; fx: FxEvent[] } {
  const fx: FxEvent[] = [];
  d.active = who;
  d.turn += who === "me" ? 1 : 0;
  const s = d[who];
  s.maxKi = Math.min(10, s.maxKi + 1);
  s.ki = s.maxKi;
  s.board.forEach((c) => (c.ready = true));
  s.powerUsed = false;
  s.raised = false;
  fx.push({ t: "turn", side: who, turn: d.turn });
  draw(d, who, fx);
  if (s.pathId === "genius" && s.maxKi % 2 === 0) draw(d, who, fx);
  // яд срабатывает в начале хода владельца отравленного персонажа
  s.board.forEach((c) => {
    if (c.poison) {
      c.hp -= c.poison;
      fx.push({ t: "dmg", target: c.uid, n: c.poison });
    }
  });
  cleanup(d, fx);
  checkWin(d);
  return { d, fx };
}

function checkWin(d: Duel) {
  if (d.me.hp <= 0) {
    d.winner = "foe";
    d.phase = "over";
  } else if (d.foe.hp <= 0) {
    d.winner = "me";
    d.phase = "over";
  }
}

function hurt(c: DuelCard, n: number, fx: FxEvent[]) {
  if (n <= 0) return;
  if (c.shield) {
    c.shield = false;
    fx.push({ t: "shield", uid: c.uid });
    return;
  }
  c.hp -= n;
  fx.push({ t: "dmg", target: c.uid, n });
}

const charge = (s: Side, n = 1) => {
  s.ult = Math.min(ULT_MAX, s.ult + n);
};

function cleanup(d: Duel, fx: FxEvent[]) {
  (["me", "foe"] as const).forEach((w) => {
    const s = d[w];
    const other = d[w === "me" ? "foe" : "me"];
    const dead: DuelCard[] = [];
    s.board = s.board.filter((c) => {
      if (c.hp > 0) return true;
      fx.push({ t: "death", uid: c.uid });
      charge(s);
      dead.push(c);
      return false;
    });
    for (const c of dead) {
      if (!c.ghost) s.grave.push(c);
      if (other.pathId === "villain") {
        s.hp -= 1;
        fx.push({ t: "dmg", target: `hero-${w}`, n: 1 });
      }
      if (s.pathId === "necro" && !c.ghost && !s.raised && s.board.length < MAX_BOARD) {
        s.raised = true;
        const g: DuelCard = { ...c, uid: `c${++uidSeq}`, atk: 1, hp: 1, maxHp: 1, kw: [], shield: false, ready: false, ghost: true, poison: 0 };
        s.board.push(g);
        fx.push({ t: "play", side: w, uid: g.uid });
        fx.push({ t: "summon", side: w, name: `Призрак: ${c.name}` });
      }
    }
  });
  checkWin(d);
}

export const canPlay = (d: Duel, who: "me" | "foe", c: DuelCard) =>
  d.phase === "play" && d.active === who && c.cost <= d[who].ki && (c.spell ? spellUseful(d, who, c.spell.eff) : d[who].board.length < MAX_BOARD);

function spellUseful(d: Duel, who: "me" | "foe", e: SpellEff): boolean {
  const mine = d[who].board.length > 0;
  if (e.k === "shield" || e.k === "buff") return mine;
  if (e.k === "dmg" && e.aoe) return d[who === "me" ? "foe" : "me"].board.length > 0;
  return true;
}

function castSpell(d: Duel, who: "me" | "foe", c: DuelCard, fx: FxEvent[]) {
  const s = d[who];
  const ek = who === "me" ? "foe" : "me";
  const foe = d[ek];
  const base = c.spell!.eff;
  const e: SpellEff = base.k === "dmg" && s.pathId === "mage" ? { ...base, n: base.n + 1 } : base;
  fx.push({ t: "spell", side: who, name: c.name, fx: c.spell!.fx });
  if (e.k === "dmg") {
    if (e.aoe) foe.board.forEach((x) => hurt(x, e.n, fx));
    else if (foe.board.length) hurt([...foe.board].sort((a, b) => a.hp - b.hp)[0], e.n, fx);
    else {
      foe.hp -= e.n;
      fx.push({ t: "dmg", target: `hero-${ek}`, n: e.n });
    }
    if (e.heal) {
      const n = Math.min(e.heal, HERO_HP - s.hp);
      s.hp += n;
      if (n) fx.push({ t: "heal", target: `hero-${who}`, n });
    }
  } else if (e.k === "heal") {
    const n = Math.min(e.n, HERO_HP - s.hp);
    s.hp += n;
    if (n) fx.push({ t: "heal", target: `hero-${who}`, n });
  } else if (e.k === "shield") {
    const list = e.all ? s.board : [[...s.board].sort((a, b) => b.atk + b.hp - a.atk - a.hp)[0]];
    list.forEach((x) => {
      x.shield = true;
      fx.push({ t: "shield", uid: x.uid });
    });
  } else if (e.k === "buff") {
    const list = e.all ? s.board : [[...s.board].sort((a, b) => b.atk - a.atk)[0]];
    list.forEach((x) => {
      x.atk += e.n;
      fx.push({ t: "heal", target: x.uid, n: e.n });
    });
  } else if (e.k === "draw") for (let i = 0; i < e.n; i++) draw(d, who, fx);
  else if (e.k === "ki") s.ki = Math.min(10, s.ki + e.n);
  else if (e.k === "ult") charge(s, e.n);
  charge(s);
}

/** Ульта героя: доступна при полной шкале, раз за заполнение */
export function heroUltimate(d0: Duel, who: "me" | "foe"): { d: Duel; fx: FxEvent[] } {
  const d = clone(d0);
  const fx: FxEvent[] = [];
  const s = d[who];
  const ek = who === "me" ? "foe" : "me";
  const foe = d[ek];
  if (d.phase !== "play" || d.active !== who || s.ult < ULT_MAX) return { d: d0, fx };
  s.ult = 0;
  fx.push({ t: "ult", side: who, name: ultName(s.heroCard, s.heroCls), hero: s.heroCard });
  switch (s.heroCls) {
    case "warrior":
      foe.board.forEach((x) => hurt(x, 3, fx));
      break;
    case "mage":
      foe.hp -= 4;
      fx.push({ t: "dmg", target: `hero-${ek}`, n: 4 });
      foe.board.forEach((x) => hurt(x, 2, fx));
      break;
    case "tank":
      s.board.forEach((x) => {
        x.shield = true;
        x.hp += 2;
        x.maxHp += 2;
        fx.push({ t: "heal", target: x.uid, n: 2 });
      });
      break;
    case "assassin": {
      const t = [...foe.board].sort((a, b) => b.atk + b.hp - a.atk - a.hp)[0];
      if (t) {
        t.shield = false;
        hurt(t, 99, fx);
      } else {
        foe.hp -= 5;
        fx.push({ t: "dmg", target: `hero-${ek}`, n: 5 });
      }
      break;
    }
    case "support": {
      const n = Math.min(8, HERO_HP - s.hp);
      s.hp += n;
      if (n) fx.push({ t: "heal", target: `hero-${who}`, n });
      s.board.forEach((x) => {
        x.atk += 1;
        fx.push({ t: "heal", target: x.uid, n: 1 });
      });
      break;
    }
  }
  cleanup(d, fx);
  return { d, fx };
}

export function play(d0: Duel, who: "me" | "foe", uid: string): { d: Duel; fx: FxEvent[] } {
  const d = clone(d0);
  const fx: FxEvent[] = [];
  const s = d[who];
  const foe = d[who === "me" ? "foe" : "me"];
  const i = s.hand.findIndex((c) => c.uid === uid);
  if (i < 0 || !canPlay(d, who, s.hand[i])) return { d: d0, fx };
  const [c] = s.hand.splice(i, 1);
  s.ki -= c.cost;
  if (c.spell) {
    castSpell(d, who, c, fx);
    cleanup(d, fx);
    return { d, fx };
  }
  c.ready = c.kw.includes("charge") || s.pathId === "bolt";
  if (s.pathId === "fighter" && c.cost <= 3) c.atk += 1;
  if (s.pathId === "guard" && c.kw.includes("taunt")) {
    c.hp += 2;
    c.maxHp += 2;
  }
  if (s.pathId === "shadow" && !c.kw.includes("first")) c.kw = [...c.kw, "first"];
  s.board.push(c);
  if (s.pathId === "idol" && s.hp < HERO_HP) {
    s.hp += 1;
    fx.push({ t: "heal", target: `hero-${who}`, n: 1 });
  }
  fx.push({ t: "play", side: who, uid: c.uid });
  if (c.kw.includes("bolt")) {
    const targets = foe.board;
    if (targets.length) hurt(targets[Math.floor(Math.random() * targets.length)], 2, fx);
    else {
      foe.hp -= 2;
      fx.push({ t: "dmg", target: `hero-${who === "me" ? "foe" : "me"}`, n: 2 });
    }
  }
  if (c.kw.includes("heal")) {
    const n = Math.min(3, HERO_HP - s.hp);
    s.hp += n;
    if (n) fx.push({ t: "heal", target: `hero-${who}`, n });
  }
  cleanup(d, fx);
  return { d, fx };
}

/** Кого можно атаковать: при Страже — только Стражей */
export function validTargets(d: Duel, who: "me" | "foe"): string[] {
  const enemy = d[who === "me" ? "foe" : "me"];
  const taunts = enemy.board.filter((c) => c.kw.includes("taunt"));
  if (taunts.length) return taunts.map((c) => c.uid);
  return [...enemy.board.map((c) => c.uid), `hero-${who === "me" ? "foe" : "me"}`];
}

export function attack(d0: Duel, who: "me" | "foe", from: string, to: string): { d: Duel; fx: FxEvent[] } {
  const d = clone(d0);
  const fx: FxEvent[] = [];
  const s = d[who];
  const enemyKey = who === "me" ? "foe" : "me";
  const enemy = d[enemyKey];
  const a = s.board.find((c) => c.uid === from);
  if (!a || !a.ready || d.active !== who || !validTargets(d, who).includes(to)) return { d: d0, fx };
  a.ready = false;
  charge(s);
  fx.push({ t: "attack", from, to });
  if (to === `hero-${enemyKey}`) {
    enemy.hp -= a.atk;
    fx.push({ t: "dmg", target: to, n: a.atk });
  } else {
    const b = enemy.board.find((c) => c.uid === to)!;
    hurt(b, a.atk, fx);
    if (s.pathId === "poison" && b.hp > 0) b.poison = 1;
    const killedFirst = a.kw.includes("first") && b.hp <= 0;
    if (!killedFirst) hurt(a, b.atk, fx);
  }
  cleanup(d, fx);
  return { d, fx };
}

export function endTurn(d0: Duel): { d: Duel; fx: FxEvent[] } {
  const d = clone(d0);
  if (d.phase !== "play") return { d: d0, fx: [] };
  d[d.active].board.forEach((c) => (c.ready = false));
  // рейд: после хода босса на последнем ходу бой заканчивается, счёт — нанесённый урон
  if (d.turnLimit && d.active === "foe" && d.turn >= d.turnLimit) {
    d.phase = "over";
    d.winner = d.me.hp > 0 ? "me" : "foe";
    return { d, fx: [] };
  }
  return startTurn(d, d.active === "me" ? "foe" : "me");
}

/** Один шаг ИИ (null — ходить больше нечем, пора завершать ход) */
export function aiStep(d: Duel): { kind: "play" | "attack"; uid: string; to?: string } | null {
  const s = d.foe;
  const playable = s.hand.filter((c) => canPlay(d, "foe", c)).sort((a, b) => b.cost - a.cost);
  if (playable.length) return { kind: "play", uid: playable[0].uid };
  const ready = s.board.filter((c) => c.ready && c.atk > 0);
  if (!ready.length) return null;
  const a = ready[0];
  const targets = validTargets(d, "foe");
  const enemyBoard = d.me.board.filter((c) => targets.includes(c.uid));
  // выгодный размен: убиваем и выживаем
  const good = enemyBoard.find((b) => a.atk >= b.hp && b.atk < a.hp);
  if (good) return { kind: "attack", uid: a.uid, to: good.uid };
  if (targets.includes("hero-me")) return { kind: "attack", uid: a.uid, to: "hero-me" };
  return { kind: "attack", uid: a.uid, to: enemyBoard.sort((x, y) => y.atk - x.atk)[0].uid };
}

export const POWER_COST = 2;

/** Приём героя: раз за ход, 2 маны */
export function heroPower(d0: Duel, who: "me" | "foe"): { d: Duel; fx: FxEvent[] } {
  const d = clone(d0);
  const fx: FxEvent[] = [];
  const s = d[who];
  const ek = who === "me" ? "foe" : "me";
  if (d.phase !== "play" || d.active !== who || s.powerUsed || s.ki < POWER_COST) return { d: d0, fx };
  s.ki -= POWER_COST;
  s.powerUsed = true;
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  if (s.power === "dmg") {
    if (d[ek].board.length) hurt(pick(d[ek].board), 2, fx);
    else {
      d[ek].hp -= 2;
      fx.push({ t: "dmg", target: `hero-${ek}`, n: 2 });
    }
  } else if (s.power === "heal") {
    const n = Math.min(3, HERO_HP - s.hp);
    s.hp += n;
    fx.push({ t: "heal", target: `hero-${who}`, n });
  } else if (s.power === "buff" && s.board.length) {
    const c = pick(s.board);
    c.atk += 2;
    fx.push({ t: "heal", target: c.uid, n: 2 });
  } else if (s.power === "shield" && s.board.length) {
    const c = pick(s.board);
    c.shield = true;
    fx.push({ t: "shield", uid: c.uid });
  } else if (s.power === "draw") draw(d, who, fx);
  else if (s.power === "raise") {
    const c = s.grave.pop();
    if (c && s.board.length < MAX_BOARD) {
      const back: DuelCard = { ...c, uid: `c${++uidSeq}`, hp: 1, ready: false, poison: 0, shield: false };
      s.board.push(back);
      fx.push({ t: "play", side: who, uid: back.uid });
      fx.push({ t: "summon", side: who, name: `Восстал: ${c.name}` });
    } else {
      s.ki += POWER_COST;
      s.powerUsed = false;
      return { d: d0, fx: [] };
    }
  } else if (s.power === "poison") {
    const t = d[ek].board.length ? pick(d[ek].board) : null;
    if (t) {
      hurt(t, 1, fx);
      t.poison = 1;
    } else {
      d[ek].hp -= 1;
      fx.push({ t: "dmg", target: `hero-${ek}`, n: 1 });
    }
  }
  cleanup(d, fx);
  return { d, fx };
}
