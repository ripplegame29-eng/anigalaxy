/** Кампания и рейд-босс «Битвы вселенных»: данные глав, этапов и босса недели */

export interface Stage {
  id: string;
  name: string;
  foe: string;
  path: string;
  hp: number;
  boss?: boolean;
  reward: { diamonds: number; dust: number; packs?: number };
  lore: string;
}
export interface Chapter {
  id: string;
  name: string;
  sub: string;
  color: string;
  art: string;
  stages: Stage[];
}

const S = (id: string, name: string, foe: string, path: string, hp: number, diamonds: number, dust: number, lore: string, boss = false, packs?: number): Stage => ({ id, name, foe, path, hp, boss, reward: { diamonds, dust, packs }, lore });

export const CHAPTERS: Chapter[] = [
  {
    id: "c1",
    name: "Глава I · Пробуждение",
    sub: "Первые шаги по мирам",
    color: "#7cc8ff",
    art: "tanjiro-kamado",
    stages: [
      S("c1s1", "Лесная тропа", "zenitsu-agatsuma", "bolt", 18, 20, 40, "Молния бьёт без предупреждения — успейте поставить защитника."),
      S("c1s2", "Деревня у реки", "nezuko-kamado", "idol", 20, 25, 50, "Кумир лечит героя каждым персонажем. Давите быстро."),
      S("c1s3", "Заброшенный храм", "rukia-kuchiki", "mage", 22, 30, 60, "Маг усиливает заклинания. Держите карты с Щитом."),
      S("c1s4", "Мост теней", "itachi-uchiha", "shadow", 24, 35, 70, "Все персонажи Тени бьют первыми — меняйтесь осторожно."),
      S("c1s5", "Владыка ночи", "muzan-kibutsuji", "necro", 32, 80, 150, "Босс главы. Некромант поднимает погибших — добивайте призраков.", true, 1),
    ],
  },
  {
    id: "c2",
    name: "Глава II · Ледяной перевал",
    sub: "Холод и яд",
    color: "#9fd0ff",
    art: "toshiro-hitsugaya",
    stages: [
      S("c2s1", "Снежная застава", "gray-fullbuster", "guard", 24, 35, 70, "Стражи с запасом здоровья. Ищите обход через заклинания."),
      S("c2s2", "Ядовитые болота", "zero-two", "poison", 25, 40, 80, "Каждый удар отравляет. Не затягивайте размены."),
      S("c2s3", "Зал расчётов", "lelouch-lamperouge", "genius", 26, 45, 90, "Гений добирает карты — закончите бой раньше, чем он соберёт связку."),
      S("c2s4", "Трон страха", "makima", "villain", 28, 50, 100, "Злодей ранит героя за каждого вашего павшего."),
      S("c2s5", "Королева льда", "esdeath", "guard", 38, 120, 220, "Босс главы с крепкой обороной.", true, 2),
    ],
  },
  {
    id: "c3",
    name: "Глава III · Звёздный предел",
    sub: "Финал сезона",
    color: "#ffd36b",
    art: "satoru-gojo",
    stages: [
      S("c3s1", "Врата бури", "kakashi-hatake", "bolt", 28, 50, 100, "Мгновенные атаки с первого хода."),
      S("c3s2", "Армия мёртвых", "sung-jinwoo", "necro", 30, 55, 110, "Призраки поднимаются за каждым павшим."),
      S("c3s3", "Сад отравы", "shinobu-kocho", "poison", 30, 60, 120, "Яд и лечение — изматывающая дуэль."),
      S("c3s4", "Небесный судья", "sosuke-aizen", "mage", 32, 70, 140, "Заклинания на +1 урона. Сохраните здоровье героя."),
      S("c3s5", "Сильнейший", "satoru-gojo", "genius", 44, 200, 400, "Финальный босс сезона.", true, 3),
    ],
  },
];

export const RAID = {
  boss: "ryomen-sukuna",
  name: "Рёмэн Сукуна",
  title: "Король проклятий",
  path: "villain",
  hp: 120,
  turns: 8,
  attemptsPerDay: 3,
  lore: "Босс недели. У вас 8 ходов, чтобы нанести как можно больше урона. Злодей ранит героя за каждого вашего павшего — держите стол.",
  tiers: [
    { dmg: 15, reward: "50 пыли" },
    { dmg: 30, reward: "40 алмазов" },
    { dmg: 50, reward: "1 пак" },
    { dmg: 80, reward: "2 пака + свиток" },
  ],
};

const KEY = "anigalaxy:duel-pve";
export interface PveSave {
  done: string[];
  raid: { day: string; tries: number; best: number; total: number };
}
export function readPve(): PveSave {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<PveSave>;
    return { done: v.done ?? [], raid: v.raid ?? { day: "", tries: 0, best: 0, total: 0 } };
  } catch {
    return { done: [], raid: { day: "", tries: 0, best: 0, total: 0 } };
  }
}
export function writePve(s: PveSave): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* приватный режим */
  }
}
export const today = () => new Date().toISOString().slice(0, 10);
