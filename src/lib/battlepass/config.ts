/**
 * Конфигурация сезона боевого пропуска (§5 ТЗ).
 *
 * Только данные: сезон, кривая XP и таблицы наград FREE/PREMIUM.
 * Суммы AC и XP живут исключительно здесь — UI и движок их не дублируют.
 *
 * Предметы — реальные id каталогов проекта (фиктивных записей нет):
 *   - теги  → `PROGRESSION_CONFIG.tags` (progression.config.ts);
 *   - рамки → `FRAMES` (cosmetics.ts): «маски» в проекте — те же рамки,
 *     поле `as` лишь подписывает их в UI названием из ТЗ.
 *
 * `dupeAc` — компенсация AC, если предмет уже есть у пользователя
 * (§5 ТЗ: дубликат не выдаётся, вместо него начисляется валюта).
 */

import type { BattlepassLine } from "../progression/types";
import type { Reward as GachaReward } from "../cards/progress";
import { gachaRewardAt } from "./gacha";

export type { BattlepassLine };

export type BpReward =
  /** Аникойны в баланс */
  | { kind: "ac"; amount: number }
  /** XP боевого пропуска (отдельная сущность, продвигает по уровням) */
  | { kind: "bpXp"; amount: number }
  /** Тег из каталога прогрессии */
  | { kind: "tag"; itemId: string; dupeAc: number }
  /** Рамка/маска из гардероба; `as` — подпись в названии (рамка/маска) */
  | { kind: "frame"; itemId: string; dupeAc: number; as?: "frame" | "mask" }
  /** Сезонное оформление профиля (виджет-декор из `PROFILE_DECORS`) */
  | { kind: "decor"; itemId: string; dupeAc: number }
  /** «Лучшая подходящая» рамка из магазина: первая невыданная из списка */
  | { kind: "framePick"; candidates: string[]; dupeAc: number }
  /** Награда карточной игры (паки, свитки, алмазы, пыль, карта): выдаёт сервер гачи */
  | { kind: "gacha"; reward: GachaReward };

export interface BpLevelDef {
  level: number;
  free?: BpReward[];
  premium?: BpReward[];
}

export interface BattlePassConfig {
  /** id сезона — входит в ключи идемпотентности и в документ прогрессии */
  seasonId: string;
  name: string;
  description: string;
  /** Оформление страницы пропуска и промо-карточки на главной */
  theme?: "hueco" | "winter";
  /** Короткая легенда сезона для промо-карточки */
  lore?: string;
  /** Границы сезона, мс (фиксированные даты — безопасны для гидратации) */
  from: number;
  to: number;
  maxLevel: number;
  /** Стоимость уровня L: `base + step × (L − 1)` (первые уровни быстрые) */
  cost: { base: number; step: number };
  /** Сколько XP пропуска даёт каждый зачисленный XP активности сайта */
  xpPerSiteXp: number;
  /** Уровни с наградами — остальные 100 уровней несут только прогресс */
  levels: BpLevelDef[];
}

/**
 * Контекст, который движок получает снаружи (сервис читает сторы):
 * премиум и купленная косметика. В server-режиме эти значения приходят
 * с сервера — клиент их не передаёт.
 */
export interface BpExtras {
  premium: boolean;
  purchased: string[];
}

/* ------------------------------- Сезон ---------------------------------- */

/**
 * Тип задания сезона.
 *
 * Задания не заводят собственных счётчиков: каждое указывает на то сезонное
 * состояние, которое движок и так ведёт в `doc.battlepass`. Поэтому прогресс
 * всегда настоящий, а обнуляется он вместе со сменой сезона — см.
 * `syncSeason` в engine.ts.
 */
export type BpMissionKind = "bpXp" | "level" | "claim";

export interface BpMission {
  id: string;
  title: string;
  description: string;
  kind: BpMissionKind;
  /** Цель в единицах kind: XP пропуска, номер уровня, число забранных наград */
  target: number;
  /** Награда за выполнение: аникойны и XP профиля (забирается вручную) */
  ac: number;
  xp: number;
}

const SEASON_MISSIONS: BpMission[] = [
  { id: "ms-xp-500", title: "Первый полёт", description: "Накопить 500 XP боевого пропуска за сезон", kind: "bpXp", target: 500, ac: 100, xp: 60 },
  { id: "ms-xp-2000", title: "Разгон", description: "Накопить 2000 XP боевого пропуска за сезон", kind: "bpXp", target: 2000, ac: 200, xp: 120 },
  { id: "ms-xp-6000", title: "Полный разгон", description: "Накопить 6000 XP боевого пропуска за сезон", kind: "bpXp", target: 6000, ac: 500, xp: 300 },
  { id: "ms-lvl-10", title: "Десятый рубеж", description: "Дойти до 10 уровня боевого пропуска", kind: "level", target: 10, ac: 150, xp: 100 },
  { id: "ms-lvl-30", title: "Тридцатый рубеж", description: "Дойти до 30 уровня боевого пропуска", kind: "level", target: 30, ac: 400, xp: 250 },
  { id: "ms-claim-20", title: "Кладоискатель", description: "Забрать 20 наград на уровнях пропуска", kind: "claim", target: 20, ac: 300, xp: 150 },
];

/** Задания сезона в порядке показа */
export const BP_MISSIONS: BpMission[] = SEASON_MISSIONS;

/* ---------------------------- Уровни наград ------------------------------ */

/**
 * Кураторские milestone-уровни сезона: предметы, рамки, теги и крупные
 * пакеты AC/XP на «реперных» точках (5, 10, 20…). Остаются неизменными —
 * балансируются вручную.
 */
const MILESTONE_LEVELS: BpLevelDef[] = [
  {
    level: 1,
    free: [{ kind: "ac", amount: 100 }],
    premium: [{ kind: "ac", amount: 250 }],
  },
  {
    level: 5,
    free: [{ kind: "ac", amount: 150 }],
    premium: [{ kind: "frame", itemId: "frame-winter-gift", dupeAc: 1500, as: "frame" }],
  },
  {
    level: 10,
    free: [{ kind: "ac", amount: 200 }],
    premium: [{ kind: "tag", itemId: "tag_north_wind", dupeAc: 8000 }],
  },
  {
    level: 13,
    free: [{ kind: "bpXp", amount: 150 }],
    premium: [{ kind: "bpXp", amount: 300 }],
  },
  {
    level: 17,
    free: [{ kind: "bpXp", amount: 250 }],
    premium: [{ kind: "bpXp", amount: 400 }],
  },
  {
    level: 20,
    free: [{ kind: "frame", itemId: "frame-winter-frost", dupeAc: 1200, as: "frame" }],
    premium: [{ kind: "frame", itemId: "frame-winter-wreath", dupeAc: 3000, as: "frame" }],
  },
  {
    level: 25,
    free: [{ kind: "frame", itemId: "frame-winter-holly", dupeAc: 1200, as: "frame" }],
    premium: [{ kind: "frame", itemId: "frame-winter-clock", dupeAc: 3000, as: "frame" }],
  },
  {
    level: 30,
    free: [{ kind: "tag", itemId: "tag_first_snow", dupeAc: 5000 }],
    premium: [{ kind: "tag", itemId: "tag_blizzard", dupeAc: 8000 }],
  },
  {
    level: 35,
    free: [{ kind: "frame", itemId: "frame-winter-icicles", dupeAc: 1200, as: "frame" }],
    premium: [{ kind: "frame", itemId: "frame-winter-fireworks", dupeAc: 3000, as: "frame" }],
  },
  {
    level: 40,
    free: [{ kind: "frame", itemId: "frame-winter-snowglobe", dupeAc: 2000, as: "frame" }],
    premium: [{ kind: "frame", itemId: "frame-winter-frostglass", dupeAc: 3000, as: "frame" }],
  },
  {
    level: 45,
    free: [{ kind: "ac", amount: 250 }],
    premium: [{ kind: "frame", itemId: "frame-winter-aurora", dupeAc: 3000, as: "frame" }, { kind: "ac", amount: 500 }],
  },
  {
    level: 50,
    free: [{ kind: "ac", amount: 500 }],
    premium: [{ kind: "tag", itemId: "tag_snow_queen", dupeAc: 10000 }],
  },
  {
    level: 55,
    free: [{ kind: "bpXp", amount: 300 }],
    premium: [{ kind: "bpXp", amount: 500 }],
  },
  {
    level: 60,
    free: [{ kind: "frame", itemId: "frame-winter-moonlit", dupeAc: 1200, as: "frame" }],
    premium: [{ kind: "tag", itemId: "tag_new_year", dupeAc: 10000 }],
  },
  {
    level: 65,
    free: [{ kind: "ac", amount: 300 }],
    premium: [{ kind: "ac", amount: 600 }],
  },
  {
    level: 70,
    free: [{ kind: "ac", amount: 800 }],
    premium: [{ kind: "frame", itemId: "frame-winter-roses", dupeAc: 6000, as: "frame" }],
  },
  {
    level: 75,
    free: [{ kind: "bpXp", amount: 400 }],
    premium: [{ kind: "bpXp", amount: 600 }],
  },
  {
    level: 80,
    free: [{ kind: "frame", itemId: "frame-winter-crystals", dupeAc: 2000, as: "frame" }],
    premium: [{ kind: "frame", itemId: "frame-winter-iceflame", dupeAc: 6000, as: "frame" }],
  },
  {
    level: 85,
    free: [{ kind: "ac", amount: 350 }],
    premium: [{ kind: "ac", amount: 750 }],
  },
  {
    level: 90,
    free: [{ kind: "frame", itemId: "frame-winter-stardust", dupeAc: 1200, as: "frame" }],
    premium: [{ kind: "tag", itemId: "tag_polar_night", dupeAc: 12000 }],
  },
  {
    level: 95,
    free: [{ kind: "bpXp", amount: 500 }],
    premium: [{ kind: "bpXp", amount: 1000 }],
  },
  {
    level: 100,
    free: [{ kind: "ac", amount: 1000 }],
    premium: [{ kind: "frame", itemId: "frame-winter-crown", dupeAc: 7500, as: "frame" }, { kind: "tag", itemId: "tag_eternal_winter", dupeAc: 7500 }, { kind: "ac", amount: 2500 }],
  },
];

/**
 * Уровни-«передышки»: на них нет наград ни на одной линии. Уровень 3
 * держим пустым, чтобы текущий уровень без наград читался как «вы здесь»
 * (покрыто тестом на статус CURRENT); остальные — ритмические паузы между
 * milestone-пакетами.
 */
const REST_LEVELS = new Set([2, 3, 11, 42, 99]);

/** Ближайший milestone-уровень ≤ n (для масштабирования filler-наград) */
const nearestMilestone = (n: number): number => {
  let best = 0;
  for (const def of MILESTONE_LEVELS) {
    if (def.level <= n) best = def.level;
    else break;
  }
  return best;
};

/**
 * Filler-награды на промежуточных уровнях, чтобы пропуск щедро сыпал на
 * каждом шаге, а не только на 22 реперных точках. Детерминированная формула
 * (без рандома — гидратация и сервер обязаны сойтись): premium заметно
 * ценнее (~2.2×), каждые 6-й уровень — двойной пакет (бандл ×2), между
 * milestone-точками акцент плавно смещается с AC на XP.
 */
const buildFillerLevels = (): BpLevelDef[] => {
  const milestoneSet = new Set(MILESTONE_LEVELS.map((def) => def.level));
  const defs: BpLevelDef[] = [];
  for (let level = 1; level <= 100; level += 1) {
    if (milestoneSet.has(level) || REST_LEVELS.has(level)) continue;
    const anchor = nearestMilestone(level);
    // 0..1 между двумя milestone-точками — плавный сдвиг AC → XP
    const phase = (level - anchor) / 5;
    const ac = Math.round((40 + level * 9) * (1 - phase));
    const bpXp = Math.round((30 + level * 7) * phase);
    // premium ~2.2× бесплатной линии
    const premAc = Math.round(ac * 2.2);
    const premBpXp = Math.round(bpXp * 2.2);
    // каждые 6-й уровень — бандл из двух пакетов (×2 в UI)
    const bundle = level % 6 === 0;
    const free: BpReward[] = [];
    const premium: BpReward[] = [];
    if (ac > 0) free.push({ kind: "ac", amount: ac });
    if (bpXp > 0) free.push({ kind: "bpXp", amount: bpXp });
    if (bundle) {
      if (ac > 0) free.push({ kind: "bpXp", amount: Math.round(bpXp * 0.5) || 20 });
    }
    if (premAc > 0) premium.push({ kind: "ac", amount: premAc });
    if (premBpXp > 0) premium.push({ kind: "bpXp", amount: premBpXp });
    if (bundle) {
      premium.push({ kind: "ac", amount: Math.round(premAc * 0.6) || 40 });
    }
    defs.push({ level, free, premium });
  }
  return defs;
};


/**
 * Зимние рамки «Зимней сказки» на промежуточных уровнях — поверх пакетов
 * AC/XP (первой в списке идёт рамка). Все предметы сезона новые: ни одна
 * рамка или тег первого сезона не повторяется. Дубль → компенсация AC.
 */
const WINTER_FREE: Record<number, string> = { 8: "lace", 66: "bells" };
const WINTER_PREMIUM: Record<number, string> = { 7: "thorns", 12: "blizzard", 53: "antlers", 78: "polestar", 88: "halo" };
const DUPE_AC: Record<string, number> = { polestar: 6000, halo: 6000, antlers: 3000, blizzard: 3000 };

const withWinterFrames = (defs: BpLevelDef[]): BpLevelDef[] =>
  defs.map((def) => {
    const f = WINTER_FREE[def.level];
    const p = WINTER_PREMIUM[def.level];
    if (!f && !p) return def;
    return {
      ...def,
      free: f ? [{ kind: "frame", itemId: `frame-winter-${f}`, dupeAc: DUPE_AC[f] ?? 1200, as: "frame" }, ...(def.free ?? [])] : def.free,
      premium: p ? [{ kind: "frame", itemId: `frame-winter-${p}`, dupeAc: DUPE_AC[p] ?? 1500, as: "frame" }, ...(def.premium ?? [])] : def.premium,
    };
  });

/** Награды гачи — последним элементом пакета уровня, чтобы главной оставалась награда сайта */
const withGachaRewards = (defs: BpLevelDef[]): BpLevelDef[] =>
  defs.map((def) => {
    const f = gachaRewardAt(def.level, "free");
    const p = gachaRewardAt(def.level, "premium");
    if (!f && !p) return def;
    return {
      ...def,
      free: f ? [...(def.free ?? []), { kind: "gacha", reward: f }] : def.free,
      premium: p ? [...(def.premium ?? []), { kind: "gacha", reward: p }] : def.premium,
    };
  });

/** Все уровни с наградами: milestone + filler, отсортированы по номеру */
const LEVELS: BpLevelDef[] = withGachaRewards(withWinterFrames(
  [...MILESTONE_LEVELS, ...buildFillerLevels()].sort((a, b) => a.level - b.level),
));

export const BATTLEPASS: BattlePassConfig = {
  seasonId: "season-2",
  name: "Сезон 2 · Зимняя сказка",
  theme: "winter",
  lore:
    "Ледяной замок под северным небом и снег, который не тает. Новые зимние рамки, титулы и ледяные герои карточной игры — а в финале эксклюзивная SS-карта Фрирен.",
  description:
    "Сто уровней, две дорожки наград и аникойны за активность: XP сайта идёт в пропуск один в один, а редкие предметы открываются только на определённых уровнях.",
  from: Date.parse("2026-12-07T00:00:00+03:00"),
  to: Date.parse("2027-02-28T21:00:00+03:00"),
  maxLevel: 100,
  cost: { base: 80, step: 9 },
  xpPerSiteXp: 1,
  levels: LEVELS,
};
