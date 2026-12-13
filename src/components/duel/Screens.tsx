"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { CATALOG, cardDef as cardDefOf } from "@/lib/cards/catalog";
import { RANKS } from "@/lib/cards/config";
import { DuelCardView } from "./DuelCardView";
import { Svg } from "./Svg";
import { GameCard } from "../cards/GameCard";
import "../../app/cards-card.css";
import { KEYWORDS, makeCard, randomDeck, statsOf, type DuelCard } from "./engine";
import { FlameFrame } from "./FlameFrame";
import { CardBack3D, FlipCard } from "./CardBack3D";
import { CardBack } from "./CardBack";
import { BACKS } from "@/lib/cards/duel-shop";
import { LEAGUE_LIST, PATHS, leagueImg, type DuelPath } from "./paths";
import { CardsApp } from "../cards/CardsApp";

const art = (id: string, w = 480) => `/api/cards/art/${id}?w=${w}`;

function Head({ kicker, title, onBack, right }: { kicker?: string; title: string; onBack: () => void; right?: React.ReactNode }) {
  return (
    <header className="du-head">
      <button type="button" className="du-head-back" onClick={onBack} aria-label="Назад">
        ‹
      </button>
      <div>
        {kicker ? <small>{kicker}</small> : null}
        <h1>{title}</h1>
      </div>
      <div className="du-head-r">{right}</div>
    </header>
  );
}

/* ============================ Выбор пути ============================ */

export function PathSelect({ onBack, onPick }: { onBack: () => void; onPick: (p: DuelPath) => void }) {
  const [i, setI] = useState(1);
  const p = PATHS[i];
  const heroes = useMemo(() => CATALOG.filter((c) => statsOf(c).kw.some((k) => p.props.includes(KEYWORDS[k].name))).slice(0, 7), [p]);
  return (
    <div className="du-screen du-paths" style={{ "--pc": p.color } as CSSProperties}>
      <div className="du-paths-bg" style={{ backgroundImage: `url(${art(p.art, 960)})` }} />
      <Head title="Выберите путь" onBack={onBack} />
      <p className="du-head-sub">Путь даёт герою приём на каждый ход. Вокруг него и собирается колода.</p>
      <div className="du-paths-main" key={p.id}>
        <div className="du-paths-art">
          { }
          <img src={art(p.art, 960)} alt="" />
          <div className="du-paths-pow">
            <small>Приём героя — можно каждый ход</small>
            <b>
              <i>2</i> {p.power.name}
            </b>
            <span>{p.power.text}</span>
          </div>
        </div>
        <div className="du-paths-info">
          <p className="du-paths-tags">{p.tags.join(" · ")}</p>
          <h2>Путь: {p.name}</h2>
          <h3>{p.motto}</h3>
          <p>{p.text}</p>
          <ol>
            {p.steps.map((s, n) => (
              <li key={s}>
                <i>{n + 1}</i>
                {s}
              </li>
            ))}
          </ol>
          <small>Берите карты со свойствами</small>
          <div className="du-paths-props">
            {p.props.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
          <div className="du-paths-btns">
            <button type="button" className="du-btn" onClick={() => onPick(p)}>
              ϟ Собрать за меня
            </button>
            <button type="button" className="du-pill" onClick={() => onPick(p)}>
              <Svg name="pen" size={15} /> Собрать самому
            </button>
          </div>
          <div className="du-paths-heroes">
            <p>☆ Эти герои усилят приём</p>
            <div>
              {heroes.map((h) => (
                 
                <img key={h.id} src={art(h.id, 200)} alt={h.name} title={h.name} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <nav className="du-paths-nav">
        {PATHS.map((x, n) => (
          <button key={x.id} type="button" className={n === i ? "on" : ""} onClick={() => setI(n)} style={{ "--pc": x.color } as CSSProperties}>
            { }
            <img src={art(x.art, 320)} alt="" />
            <span>
              {x.icon} {x.name}
            </span>
          </button>
        ))}
      </nav>
    </div>
  );
}

/* ============================ Рейтинг ============================ */

const NICKS = ["Katsuki", "Waman", "GABII", "severeven", "kitsune", "McDuck", "Aoiha", "fog", "BaByBu", "sema87", "Serega", "uid", "yupixxx", "Fantom", "Neitrino", "SAH4R", "mambo", "Penaple", "Terarx", "END-ZERO"];

export type DuelRecord = { at: number; win: boolean; mode: "normal" | "rating" | "hardcore"; foe: string; hero: string; turns: number };
export const HIST_KEY = "anigalaxy:duel-history";
export function readHistory(): DuelRecord[] {
  try {
    return JSON.parse(localStorage.getItem(HIST_KEY) ?? "[]") as DuelRecord[];
  } catch {
    return [];
  }
}

/** Верхние ступени «Вершины»: свои имена, места и цвета */
const APEX_TIERS = [
  { name: "Звёздный трон", sub: "Десятка лучших", from: 0, to: 3, color: "#ffd36b" },
  { name: "Небесный круг", sub: "Сотня лучших", from: 3, to: 6, color: "#7cc8ff" },
  { name: "Ледяной венец", sub: "Тысяча лучших", from: 6, to: 12, color: "#b46bff" },
  { name: "Восхождение", sub: "На вершине", from: 12, to: 20, color: "#cfe4ff" },
];
const LEAGUE_REWARD: Record<string, { packs: number; premium: number; coins: number; arena?: string; card?: string; tier: string }> = {
  wood: { packs: 1, premium: 0, coins: 50, card: "kazuma-sato", tier: "Обычная" },
  silver: { packs: 1, premium: 0, coins: 80, card: "natsu-dragneel", tier: "Редкая" },
  gold: { packs: 2, premium: 0, coins: 120, card: "minato-namikaze", tier: "Редкая" },
  emerald: { packs: 2, premium: 0, coins: 150, card: "emilia", tier: "Эпическая" },
  sapphire: { packs: 2, premium: 1, coins: 200, card: "rem", tier: "Эпическая" },
  diamond: { packs: 3, premium: 1, coins: 300, arena: "Ледяной зал", card: "frieren", tier: "Эпическая" },
  amethyst: { packs: 3, premium: 1, coins: 350, arena: "Ледяной зал", card: "zero-two", tier: "Легендарная" },
  ruby: { packs: 4, premium: 1, coins: 400, arena: "Адская бездна", card: "makima", tier: "Легендарная" },
  platinum: { packs: 4, premium: 2, coins: 500, arena: "Адская бездна", card: "satoru-gojo", tier: "Легендарная" },
  master: { packs: 5, premium: 2, coins: 600, arena: "Адская бездна", card: "toshiro-hitsugaya", tier: "Мифическая" },
  grandmaster: { packs: 5, premium: 3, coins: 800, arena: "Адская бездна", card: "esdeath", tier: "Мифическая" },
  shadow: { packs: 6, premium: 3, coins: 1000, arena: "Адская бездна", card: "itachi-uchiha", tier: "Призрачная · 900 в мире" },
  cosmos: { packs: 6, premium: 4, coins: 1200, arena: "Адская бездна", card: "sung-jinwoo", tier: "Реликвия · 100 в мире" },
  legend: { packs: 8, premium: 4, coins: 1500, arena: "Адская бездна", card: "monkey-d-luffy", tier: "Реликвия · 100 в мире" },
  apex: { packs: 10, premium: 5, coins: 2500, arena: "Адская бездна", card: "sosuke-aizen", tier: "Абсолютная · 10 в мире" },
};

const ROMAN = ["I", "II", "III", "IV"];
const LEAGUE_TEXT: Record<string, string> = {
  wood: "Первые шаги в Хрониках Бесконечности. Здесь учатся ходить, играть карты и беречь здоровье героя.",
  silver: "Вы освоили основы. Соперники уже не прощают ошибок в расстановке и в выборе момента для удара.",
  gold: "Золотая лига: уверенные игроки с собранными колодами и своим стилем боя.",
  emerald: "Изумрудный ранг открывает первые эпические награды и героев из любимых миров.",
  sapphire: "Холодный расчёт и точные размены. Дальше начинается настоящая охота за легендарными картами.",
  diamond: "Алмазная лига. Колоды отточены, каждая карта в руке на вес золота.",
  amethyst: "Аметист: первые легендарные награды и игроки, которые читают бой на ход вперёд.",
  ruby: "Рубин — лига агрессивных тактик. Побеждает тот, кто первым возьмёт инициативу.",
  platinum: "Платина собирает тех, кто стабильно побеждает. Здесь решают мелочи.",
  master: "Мастера знают метагу наизусть. Награды — мифические герои и Небесный храм.",
  grandmaster: "Грандмастера держат планку сезона. Сюда доходят единицы.",
  shadow: "Тень: призрачные карты и игроки, о которых ходят легенды.",
  cosmos: "Космос — лига реликвий. Каждая победа тут оставляет след на рейтинге.",
  legend: "Легенда сезона. Ваше имя видят все, а до вершины остаётся один шаг.",
  apex: "Вершина. Десятка лучших игроков и право называться чемпионом Зимней сказки.",
};

/** Эмблема лиги: крылья за гербом + шестигранный значок дивизиона */
function LeagueCrest({ id, color, div = 0, dim, size = 210 }: { id: string; color: string; div?: number; dim?: boolean; size?: number }) {
  return (
    <div className="lgc" style={{ "--lc": color, width: size, height: size } as CSSProperties}>
      <i className="lgc-glow" />
      { }
      <img className={`lgc-emb${dim ? " dim" : ""}`} src={leagueImg(id)} alt="" draggable={false} />
      <b className="lgc-div">{ROMAN[div] ?? "I"}</b>
    </div>
  );
}

function LeagueModal({ n, here, onPick, onClose, onPlayers, onRewards }: { n: number; here: number; onPick: (n: number) => void; onClose: () => void; onPlayers: () => void; onRewards: () => void }) {
  const l = LEAGUE_LIST[n];
  const rw = LEAGUE_REWARD[l.id];
  const total = LEAGUE_LIST.length;
  const rank = total - n;
  const isHere = n === here;
  const skin = LEAGUE_LIST.find((x) => LEAGUE_REWARD[x.id].card && LEAGUE_REWARD[x.id].tier !== "Без скина");
  const top = n === 0;
  const tabs = [...LEAGUE_LIST.keys()].reverse();
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabsRef.current?.querySelector<HTMLElement>(".on")?.scrollIntoView({ inline: "center", block: "nearest" });
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [n, onClose]);
  const steps = top ? [0] : [3, 2, 1, 0];
  return (
    <div className="lgm" onClick={onClose} role="dialog" aria-modal="true" aria-label={l.name}>
      <div className="lgm-box" onClick={(e) => e.stopPropagation()} style={{ "--lc": l.color } as CSSProperties}>
        <div className="lgm-tabs">
          <div ref={tabsRef}>
            {tabs.map((i) => (
              <button key={LEAGUE_LIST[i].id} type="button" className={i === n ? "on" : ""} onClick={() => onPick(i)} style={{ "--lc": LEAGUE_LIST[i].color } as CSSProperties}>
                { }
                <img src={leagueImg(LEAGUE_LIST[i].id)} alt="" />
                <span>{LEAGUE_LIST[i].name}</span>
              </button>
            ))}
          </div>
          <button type="button" className="lgm-x" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div className="lgm-scroll" key={l.id}>
          <div className="lgm-hero">
            <div className="lgm-art">
              <LeagueCrest id={l.id} color={l.color} size={190} />
            </div>
            <div className="lgm-info">
              <small>
                Лига {rank} из {total}
              </small>
              <h2>
                {l.name}
                {top ? "" : " I"}
              </h2>
              <b className="lgm-sub">{["Первые шаги", "Освоились", "Уверенный ход", "Свежая сила", "Холодный расчёт", "Алмазная хватка", "Первые легенды", "Агрессивный темп", "Стабильные победы", "Знаток меты", "Держат планку", "Призрачная игра", "Дыхание космоса", "Имя на слуху", "Вершина сезона"][rank - 1]}</b>
              <p>{LEAGUE_TEXT[l.id]}</p>
              <div className="lgm-btns">
                <span className={isHere ? "here" : ""}>{isHere ? "Вы здесь" : "Откроется с рейтингом"}</span>
                <button type="button" onClick={onPlayers}>
                  <Svg name="crown" size={15} /> Игроки лиги
                </button>
              </div>
            </div>
          </div>

          <div className="lgm-rw">
            <div className="lgm-rw-art">
              { }
              <img className="lgm-rw-frame" src={`/duel/frames/${l.id}.webp?v=2`} alt="" />
              <span className="lgm-rw-back">
                <CardBack look={BACKS[Math.min(BACKS.length - 1, Math.floor((rank - 1) / 3))].look} />
              </span>
            </div>
            <div className="lgm-rw-t">
              <small>Награды сезона</small>
              <b>
                Дойдите до лиги «{l.name}» — и в конце сезона получите:
              </b>
              <span>
                Рамка и рубашка «{l.name}» · {rw.packs} {rw.packs === 1 ? "пак" : "пака"}
                {rw.premium ? ` · ${rw.premium} Premium` : ""} · {rw.coins} койнов
              </span>
              {rw.card ? (
                <em>
                  Герой: {cardDefOf(rw.card)?.name ?? rw.card} · {rw.tier}
                  {rw.arena ? ` · арена «${rw.arena}»` : ""}
                </em>
              ) : skin ? (
                <em>
                  Карта-скин «Чемпион зимы» — с лиги «{skin.name}»
                </em>
              ) : null}
            </div>
            <button type="button" className="lgm-rw-btn" onClick={onRewards}>
              Все награды сезона ›
            </button>
          </div>

          <p className="lgm-h">{top ? "Высшая ступень — без делений" : "Ступени лиги — от IV к I, в каждой 2 звезды"}</p>
          <div className={`lgm-steps${top ? " one" : ""}`}>
            {steps.map((d) => (
              <div key={d} className={d === 0 ? "on" : ""}>
                <LeagueCrest id={l.id} color={l.color} div={d} size={76} />
                <b>
                  {l.name} {ROMAN[d]}
                </b>
                <i>
                  <Svg name="star" size={11} />
                  <Svg name="star" size={11} />
                </i>
              </div>
            ))}
          </div>
          {top ? null : <p className="lgm-note">С III знак обрастает узором, на II — крупнеет, на I — получает корону.</p>}

          <div className="lgm-how">
            <p className="lgm-h">Как это работает</p>
            <ul>
              <li>
                <Svg name="star" size={16} />
                <span>Побеждайте и собирайте звёзды: 2 звезды — и вы на ступень выше, от IV к I, а за I — следующая лига.</span>
              </li>
              <li>
                <Svg name="shield" size={16} />
                <span>{rank <= 2 ? "В этой лиге поражение звёзд не отнимает — пробуйте смело." : "Поражение отнимает звезду, но полная шкала под рангом — щит: он сбережёт звезду."}</span>
              </li>
              <li>
                <Svg name="fire" size={16} />
                <span>Побеждайте подряд — за серию побед даём дополнительные звёзды.</span>
              </li>
              <li>
                <Svg name="check" size={16} />
                <span>Хорошие бои заполняют шкалу под рангом. Ранг держится до конца сезона.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Rating({ onBack, owned = new Set<string>() }: { onBack: () => void; owned?: Set<string> }) {
  const [mode, setMode] = useState<"r" | "h">("r");
  const [view, setView] = useState<"main" | "history" | "rewards">("main");
  const [board, setBoard] = useState<"league" | "apex" | "friends">("league");
  const [pick, setPick] = useState(LEAGUE_LIST.length - 1);
  const [info, setInfo] = useState<number | null>(null);
  const lg = LEAGUE_LIST[pick];
  if (view === "history") return <History onBack={() => setView("main")} />;
  if (view === "rewards") return <SeasonRewards onBack={() => setView("main")} mode={mode} onMode={setMode} />;
  const hc = mode === "h";
  const epic = [...owned].filter((id) => (cardDefOf(id)?.rank ?? 0) >= 2).length;
  const leg = [...owned].filter((id) => (cardDefOf(id)?.rank ?? 0) >= 3).length;
  const games = readHistory().filter((h) => h.mode === "normal").length;
  const reqs: [string, boolean, string?][] = [
    ["Колода из 20 карт", true],
    ["Обучение «Основы»", false, "0 из 3"],
    ["Сыграть 3 обычных боя", games >= 3, `${Math.min(3, games)} из 3`],
    ["Все карты колоды — Эпические или выше", epic >= 20, `${Math.min(20, epic)} из 20`],
    ["Легендарных или выше", leg >= 3, `${Math.min(3, leg)} из 3`],
  ];
  return (
    <div className={`du-screen du-arena rt${hc ? " rt-hc" : ""}`}>
      <Head
        kicker="Хроники Бесконечности"
        title={hc ? "Адский режим" : "Рейтинг"}
        onBack={onBack}
        right={
          <>
            <span className="du-pill sm">
              <Svg name="crown" size={15} /> Сезон «Зимняя сказка» · 78 дней
            </span>
            <button type="button" className="du-pill" onClick={() => setView("history")}>
              <Svg name="history" size={16} /> История
            </button>
            <button type="button" className="du-btn" onClick={() => setView("rewards")}>
              <Svg name="trophy" size={16} /> Награды сезона
            </button>
          </>
        }
      />
      <div className="rt-grid">
        <div className="du-ladder">
          <p>
            Путь к вершине <small>нажмите на лигу</small>
          </p>
          {LEAGUE_LIST.map((l, n) => (
            <button key={l.id} type="button" className={`du-league${n === pick ? " sel" : ""}${n === LEAGUE_LIST.length - 1 ? " on" : ""}`} onClick={() => {
                setPick(n);
                setInfo(n);
              }} style={{ "--lc": l.color } as CSSProperties}>
              { }
              <img src={leagueImg(l.id)} alt="" />
              <span>{l.name}</span>
              {n === LEAGUE_LIST.length - 1 ? <em>Вы здесь</em> : null}
            </button>
          ))}
        </div>

        <div className="rt-mid">
          <div className="du-seg">
            <button type="button" className={!hc ? "on" : ""} onClick={() => setMode("r")}>
              <Svg name="shield" size={16} /> Рейтинг
            </button>
            <button type="button" className={hc ? "on hc" : ""} onClick={() => setMode("h")}>
              <Svg name="fire" size={16} /> Адский режим
            </button>
          </div>

          {hc ? (
            <>
              <small className="du-acc hc">Адский рейтинг</small>
              <b className="du-big">Ещё без ранга</b>
              <p>Первый бой на ставку откроет ваш адский ранг.</p>
              <div className="rt-req">
                <div className="rt-req-h">
                  <b>Что нужно для адского режима</b>
                  <em>
                    {reqs.filter((r) => r[1]).length} из {reqs.length}
                  </em>
                </div>
                {reqs.map(([t, ok, v]) => (
                  <div key={t} className={`rt-req-row${ok ? " ok" : ""}`}>
                    <i>
                      <Svg name={ok ? "check" : "lock"} size={13} />
                    </i>
                    <span>{t}</span>
                    {v ? <b>{v}</b> : null}
                  </div>
                ))}
              </div>
              <p className="rt-stake">
                <Svg name="fire" size={15} /> На кону вся колода: проиграете — 15 карт сгорят, 5 заберёт соперник. Победите — заберёте 5 его карт. Остальная коллекция не тронута.
              </p>
              <button type="button" className="du-btn wide hc">
                <Svg name="album" size={16} /> Собрать колоду для адского режима
              </button>
            </>
          ) : (
            <>
              <small className="du-acc">Рейтинг откроется</small>
              <b className="du-big">
                {Math.min(10, games)} из 10
              </b>
              <div className="du-dashes">
                {Array.from({ length: 10 }, (_, n) => (
                  <i key={n} className={n < games ? "on" : ""} />
                ))}
              </div>
              <p>Сыграйте 10 обычных боёв — тогда откроем рейтинг и начнём с вашего настоящего уровня.</p>
              <button type="button" className="du-btn wide" disabled={games < 10}>
                <Svg name="lock" size={16} /> {games < 10 ? "Рейтинг пока закрыт" : "Играть рейтинг"}
              </button>
            </>
          )}
        </div>

        <div className="du-board">
          <div className="du-board-h">
            <span>
              <small>{board === "apex" ? "Вершина сезона" : board === "friends" ? "Друзья" : `${hc ? "Адский режим · " : ""}${lg.name}`}</small>
              {board === "league" ? `${hc ? 4 : 99} игроков` : board === "apex" ? "лучшие игроки" : "в игре"}
            </span>
            <div className="du-seg sm">
              <button type="button" className={board === "league" ? "on" : ""} onClick={() => setBoard("league")}>
                {lg.name}
              </button>
              <button type="button" className={board === "apex" ? "on" : ""} onClick={() => setBoard("apex")}>
                Вершина
              </button>
              <button type="button" className={board === "friends" ? "on" : ""} onClick={() => setBoard("friends")}>
                Друзья
              </button>
            </div>
          </div>
          <div className="du-board-list">
            {board === "apex"
              ? APEX_TIERS.map((t) => (
                  <div key={t.name} className="rt-apex" style={{ "--tc": t.color } as CSSProperties}>
                    <p>
                      <b>{t.name}</b>
                      <i />
                      <small>{t.sub}</small>
                    </p>
                    {NICKS.slice(t.from, t.to).map((n, k) => (
                      <div key={n} className={`du-board-row${t.from === 0 ? " top" : ""}`}>
                        <b>{t.from + k + 1}</b>
                        { }
                        <img src={art(CATALOG[((t.from + k) * 23) % CATALOG.length].id, 80)} alt="" />
                        <span>{n}</span>
                        { }
                        <img className="du-medal" src={leagueImg("apex")} alt="" />
                        <em className="rt-stars">
                          <Svg name="star" size={12} /> {Math.max(3, 118 - (t.from + k) * 7)}
                        </em>
                      </div>
                    ))}
                  </div>
                ))
              : board === "friends"
                ? <p className="rt-empty">Добавьте друзей — их места появятся здесь.</p>
                : NICKS.slice(0, hc ? 4 : 20).map((n, k) => (
                    <div key={n} className="du-board-row">
                      <b>{k + 1}</b>
                      { }
                      <img src={art(CATALOG[(k * 23) % CATALOG.length].id, 80)} alt="" />
                      <span>{n}</span>
                      <em>
                        {lg.name} {k < 3 ? "I" : "II"}
                      </em>
                      { }
                      <img className="du-medal" src={leagueImg(lg.id)} alt="" />
                    </div>
                  ))}
          </div>
          <div className="du-board-f">
            <b>{hc ? "У вас ещё нет адского ранга" : "Вы ещё не в рейтинге"}</b>
            <small>{hc ? "Ранг появится после первого боя на ставку" : "Откроете рейтинг — и попадёте в таблицу"}</small>
          </div>
        </div>
      </div>
      {info !== null ? (
        <LeagueModal
          n={info}
          here={LEAGUE_LIST.length - 1}
          onPick={(i) => {
            setInfo(i);
            setPick(i);
          }}
          onClose={() => setInfo(null)}
          onPlayers={() => {
            setPick(info);
            setBoard("league");
            setInfo(null);
          }}
          onRewards={() => {
            setInfo(null);
            setView("rewards");
          }}
        />
      ) : null}
    </div>
  );
}

function History({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<"all" | "normal" | "rating" | "hardcore">("all");
  const [list] = useState(() => readHistory());
  const shown = list.filter((h) => tab === "all" || h.mode === tab).slice().reverse();
  const wins = list.filter((h) => h.win).length;
  return (
    <div className="du-screen du-arena">
      <Head kicker="Бои с игроками" title="История боёв" onBack={onBack} />
      <div className="gx-hs">
        <div className="hs-stats">
          <span>
            <b>{list.length}</b>
            <small>боёв</small>
          </span>
          <span className="w">
            <b>{wins}</b>
            <small>побед</small>
          </span>
          <span className="l">
            <b>{list.length - wins}</b>
            <small>поражений</small>
          </span>
          <span>
            <b>{list.length ? Math.round((wins / list.length) * 100) : 0}%</b>
            <small>винрейт</small>
          </span>
        </div>
        <div className="du-seg">
          {(
            [
              ["all", "Все"],
              ["normal", "Обычные"],
              ["rating", "Рейтинг"],
              ["hardcore", "Адский режим"],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" className={tab === v ? "on" : ""} onClick={() => setTab(v)}>
              {l}
            </button>
          ))}
        </div>
        <div className="hs-list">
          {shown.length === 0 ? (
            <div className="hs-empty">
              <Svg name="history" size={40} />
              <b>Боёв пока нет</b>
              <p>Сыграйте бой — он появится здесь: с кем, каким героем и чем закончился.</p>
            </div>
          ) : (
            shown.map((h, i) => (
              <div key={i} className={`hs-row ${h.win ? "w" : "l"}`}>
                <em>{h.win ? "Победа" : "Поражение"}</em>
                { }
                <img src={art(h.hero, 96)} alt="" />
                <span>
                  <b>против {h.foe}</b>
                  <small>
                    {h.mode === "normal" ? "Обычный бой" : h.mode === "rating" ? "Рейтинг" : "Адский режим"} · {h.turns} ходов
                  </small>
                </span>
                <time>{new Date(h.at).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function SeasonRewards({ onBack, mode, onMode }: { onBack: () => void; mode: "r" | "h"; onMode: (m: "r" | "h") => void }) {
  const order = [...LEAGUE_LIST].reverse();
  const [i, setI] = useState(5);
  const lg = order[i];
  const r = LEAGUE_REWARD[lg.id];
  return (
    <div className={`du-screen du-arena gx-sr${r.arena === "Адская бездна" ? " hell" : ""}`} style={{ "--lc": lg.color } as CSSProperties}>
      <Head
        kicker="Сезон «Зимняя сказка»"
        title="Награды сезона"
        onBack={onBack}
        right={
          <div className="du-seg">
            <button type="button" className={mode === "r" ? "on" : ""} onClick={() => onMode("r")}>
              <Svg name="shield" size={15} /> Рейтинг
            </button>
            <button type="button" className={mode === "h" ? "on hc" : ""} onClick={() => onMode("h")}>
              <Svg name="fire" size={15} /> Адский режим
            </button>
          </div>
        }
      />
      <div className="sr-main" key={lg.id}>
        <div className="sr-left">
          { }
          <LeagueCrest key={lg.id} id={lg.id} color={lg.color} size={240} />
          <h2 style={{ color: lg.color }}>{lg.name}</h2>
          <p className="sx-k">В конце сезона</p>
          <div className="sr-items">
            <span>
              { }
              <img src="/cards/pack.webp?v=7" alt="" />
              <b>
                {r.packs * (mode === "h" ? 2 : 1)} <small>{r.packs === 1 ? "пак" : "пака"}</small>
              </b>
            </span>
            {r.premium ? (
              <span>
                { }
                <img src="/cards/offers/2.webp?v=7" alt="" />
                <b>
                  {r.premium} <small>Premium</small>
                </b>
              </span>
            ) : null}
            <span>
              { }
              <img className="sr-coin-img" src="/coin.png" alt="" />
              <b>
                {r.coins * (mode === "h" ? 2 : 1)} <small>койнов</small>
              </b>
            </span>
          </div>
          {r.arena ? (
            <div className="sr-arena">
              { }
              <img className={r.arena === "Адская бездна" ? "hell" : ""} src={r.arena === "Адская бездна" ? "/duel/arena-hell-sm.webp" : "/duel/arena.webp"} alt="" />
              <b>Арена «{r.arena}»</b>
            </div>
          ) : null}
        </div>
        <div className="sr-card">
          {r.card ? (
            <>
              <div className="sr-card-in">
                <FlipCard key={lg.id} back={<CardBack3D id={lg.id} color={lg.color} name={lg.name} flat />}>
                  <GameCard cardId={r.card} foil={r.tier !== "Обычная"} live sizes="420px" />
                </FlipCard>
              </div>
              <span className="sr-hint">Потяните, чтобы повернуть карту</span>
              <p className="sr-cap">
                <small>Особая карта сезона</small>
                <b>Чемпион зимы</b>
                <em>{r.tier}</em>
              </p>
            </>
          ) : (
            <div className="sr-nocard">
              <Svg name="lock" size={40} />
              <b>Особая карта сезона</b>
              <small>Открывается с лиги «Изумруд»</small>
            </div>
          )}
        </div>
        <div className="sr-right">
          <FlameFrame key={`${lg.id}-${mode}`} id={lg.id} color={lg.color} fire={mode === "h"} />
          <div className="sr-you">
            <p>
              <b>Вы</b>
              <small>Таким вас увидят после сезона: рамка аватара и рубашка карт лиги</small>
            </p>
            <div className="sr-back">
              <CardBack3D key={lg.id} id={lg.id} color={lg.color} name={lg.name} />
            </div>
          </div>
        </div>
      </div>
      <div className="sr-strip">
        {order.map((l, n) => (
          <button key={l.id} type="button" className={n === i ? "on" : ""} onClick={() => setI(n)} style={{ "--lc": l.color } as CSSProperties}>
            { }
            <img src={leagueImg(l.id)} alt="" />
            <span>{l.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ============================ Вызов игрока ============================ */

export function Challenge({ onBack }: { onBack: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  return (
    <div className="du-screen du-arena">
      <Head kicker="Хроники Бесконечности" title="Вызвать игрока" onBack={onBack} right={<button type="button" className="du-pill">⚙ Кто может меня вызывать</button>} />
      <div className="du-chal">
        <div className="du-chal-l">
          <label className="du-search">
            ⌕ <input placeholder="Ник игрока" />
          </label>
          <p className="du-chal-k">
            Друзья <span>● 0 в игре</span>
          </p>
          <div className="du-friend">
            { }
            <img src={art("frieren", 80)} alt="" />
            <span>
              <b>Lumina</b>
              <small>Не в сети</small>
            </span>
            <em>›</em>
          </div>
          <div className="du-chal-f">
            <div>
              <b>Ссылка для друга</b>
              <small>Кто откроет первым — с тем и сыграете. Без ставки, просто поиграть.</small>
            </div>
            <button type="button" className="du-pill" onClick={() => setCode(Math.random().toString(36).slice(2, 10).toUpperCase())}>
              🔗 {code ? code : "Сделать ссылку"}
            </button>
            <div className="du-chal-code">
              <span>Есть код друга?</span>
              <input placeholder="КОД ИЗ 8 ЗНАКОВ" maxLength={8} />
              <button type="button" className="du-pill">
                Войти
              </button>
            </div>
          </div>
        </div>
        <div className="du-chal-r">
          <i><Svg name="users" size={22} /></i>
          <b>Кого позовём?</b>
          <p>Выберите друга, найдите игрока по нику или отправьте ссылку. Дружеский бой — ничего не теряешь.</p>
        </div>
      </div>
    </div>
  );
}

/* ============================ Коллекция ============================ */

export function Collection({ onBack, owned }: { onBack: () => void; owned: Set<string> }) {
  const [q, setQ] = useState("");
  const [ki, setKi] = useState<number | null>(null);
  const [rk, setRk] = useState<number | null>(null);
  const [own, setOwn] = useState<"all" | "mine" | "no">("all");
  const cards = useMemo(() => CATALOG.map((c) => makeCard(c)), []);
  const [sel, setSel] = useState<DuelCard>(cards[0]);
  const list = cards.filter(
    (c) =>
      (!q || (c.name + c.series).toLowerCase().includes(q.toLowerCase())) &&
      (ki === null || (ki === 7 ? c.cost >= 7 : c.cost === ki)) &&
      (rk === null || c.rank === rk) &&
      (own === "all" || (own === "mine" ? owned.has(c.id) : !owned.has(c.id))),
  );
  return (
    <div className="du-screen du-coll">
      <div className="du-coll-main">
        <Head
          title="Моя коллекция"
          onBack={onBack}
          right={
            <>
              <label className="du-search wide">
                ⌕ <input placeholder="Имя, вселенная, способность" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
              {(["all", "mine", "no"] as const).map((o) => (
                <button key={o} type="button" className={`du-pill${own === o ? " on" : ""}`} onClick={() => setOwn(o)}>
                  {o === "all" ? "Все" : o === "mine" ? "Мои" : "Нет у меня"}
                </button>
              ))}
            </>
          }
        />
        <div className="du-filters">
          <span>Мана</span>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <button key={n} type="button" className={ki === n ? "on" : ""} onClick={() => setKi(ki === n ? null : n)}>
              {n === 7 ? "7+" : n}
            </button>
          ))}
          <span>Класс</span>
          {RANKS.map((r) => (
            <button key={r.id} type="button" className={rk === r.id ? "on" : ""} onClick={() => setRk(rk === r.id ? null : r.id)}>
              {r.short}
            </button>
          ))}
        </div>
        <div className="du-coll-grid">
          {list.slice(0, 120).map((c) => (
            <div key={c.uid} className={`du-coll-c${owned.has(c.id) ? "" : " no"}${sel.uid === c.uid ? " sel" : ""}`}>
              <DuelCardView card={c} size="lg" onClick={() => setSel(c)} />
              <b>{c.name}</b>
              <small>{owned.has(c.id) ? `${RANKS[c.rank].short} · ${c.series}` : "Нет в коллекции"}</small>
            </div>
          ))}
        </div>
      </div>
      <aside className="du-coll-side">
        <div className="du-coll-count">
          <b>{owned.size}</b>
          <span>/ {CATALOG.length}</span>
          <small>героев собрано</small>
          <i>
            <i style={{ width: `${(owned.size / CATALOG.length) * 100}%` }} />
          </i>
        </div>
        <div className="du-coll-det">
          <DuelCardView card={sel} size="xl" />
          <div>
            <small>Класс {RANKS[sel.rank].short} · Персонаж</small>
            <h3>{sel.name}</h3>
            <p>{sel.series}</p>
          </div>
        </div>
        <div className="du-peek-st">
          <span>
            <b className="c">{sel.cost}</b> Мана
          </span>
          <span>
            <b className="a">{sel.atk}</b> Атака
          </span>
          <span>
            <b className="h">{sel.hp}</b> Здоровье
          </span>
        </div>
        {sel.kw.map((k) => (
          <div key={k} className="du-peek-kw">
            <b>
              {KEYWORDS[k].icon} {KEYWORDS[k].name}
            </b>
            <span>{KEYWORDS[k].text}</span>
          </div>
        ))}
        <button type="button" className="du-btn wide">
          ＋ Собрать с ним колоду
        </button>
      </aside>
    </div>
  );
}

/* ============================ Задания ============================ */

const QUESTS = [
  { art: "levi", t: "Око за око", d: "Дважды разменяйтесь: в одной атаке погибают оба персонажа", goal: 2, coins: 10 },
  { art: "naruto-uzumaki", t: "Главная роль", d: "Победите, разыграв главную карту колоды", goal: 1, coins: 10 },
  { art: "makima", t: "На волоске", d: "Победите, когда у вас осталось не больше 10 здоровья", goal: 1, coins: 20 },
];

export function Tasks({ onBack, onPlay }: { onBack: () => void; onPlay: () => void }) {
  return (
    <div className="du-screen du-arena">
      <Head
        kicker="Новые через 17 часов"
        title="Задания"
        onBack={onBack}
        right={
          <>
            <span className="du-pill sm"><Svg name="coin" size={15} /> 10 365 · <Svg name="crown" size={15} /> 0</span>
            <button type="button" className="du-btn" onClick={onPlay}>
              <Svg name="swords" size={16} /> В бой
            </button>
          </>
        }
      />
      <div className="du-quests">
        {QUESTS.map((q, i) => (
          <article key={q.t} className="du-quest" style={{ animationDelay: `${i * 0.12}s` }}>
            { }
            <img src={art(q.art, 960)} alt="" />
            <button type="button" className="du-quest-re" aria-label="Заменить задание">
              ⟳
            </button>
            <div className="du-quest-b">
              <h3>{q.t}</h3>
              <p>{q.d}</p>
              <div className="du-quest-p">
                <i>
                  <i />
                </i>
                <b>0 / {q.goal}</b>
              </div>
              <div className="du-quest-r">
                <span><Svg name="coin" size={16} /> {q.coins} монет</span>
                <span><Svg name="crown" size={16} /> 1 корона</span>
              </div>
            </div>
          </article>
        ))}
        <div className="du-quest-pack">
          { }
          <img className="du-pack-img big" src="/cards/pack.webp?v=7" alt="Пак" />
          <b>+1 пак</b>
          <small>За все три задания</small>
          <em>0 / 3</em>
        </div>
      </div>
      <div className="du-crownweek">
        <div>
          <h3>
            Короны недели <small>ещё 41 час</small>
          </h3>
          <p>Соберите ряд корон — пак ваш</p>
          <small>+1 корона за задание · +1 за победу (сегодня 0 из 4)</small>
        </div>
        {[5, 10, 15, 20, 25, 30].map((n, i) => (
          <div key={n} className={`du-cw${i === 0 ? " on" : ""}`}>
            { }
            <img className="du-pack-img" src="/cards/pack.webp?v=7" alt="" />
            <span>
              <b>{i === 5 ? "1 Premium-пак" : "1 пак"}</b>
              <i className="du-cw-crowns">{[0, 1, 2, 3, 4].map((k) => <Svg key={k} name="crown" size={12} />)}</i>
              <small>{i === 0 ? "Ещё 5 корон" : `${n} корон`}</small>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================ Открытие бустера ============================ */

export function BoosterOpen({ onBack, onGot }: { onBack: () => void; onGot: (ids: string[]) => void }) {
  const [stage, setStage] = useState<"pack" | "tear" | "cards">("pack");
  const [flipped, setFlipped] = useState<number[]>([]);
  const [cards] = useState(() => {
    // 5 карт: одна гарантированно A или выше
    const pick = (r: number) => {
      const pool = CATALOG.filter((c) => c.rank === r);
      return makeCard(pool[Math.floor(Math.random() * pool.length)]);
    };
    const roll = () => {
      const x = Math.random();
      return x < 0.02 ? 4 : x < 0.08 ? 3 : x < 0.25 ? 2 : x < 0.55 ? 1 : 0;
    };
    return [pick(roll()), pick(roll()), pick(roll()), pick(roll()), pick(Math.max(2, roll()))];
  });
  const open = () => {
    setStage("tear");
    window.setTimeout(() => setStage("cards"), 1100);
  };
  const flip = (i: number) => {
    if (flipped.includes(i)) return;
    const next = [...flipped, i];
    setFlipped(next);
    if (next.length === cards.length) onGot(cards.map((c) => c.id));
  };
  const best = Math.max(...cards.map((c) => c.rank));
  return (
    <div className="du-screen du-booster-scr">
      <Head title="Паки" onBack={onBack} />
      {stage !== "cards" ? (
        <div className={`du-pack-stage ${stage}`}>
          <button type="button" className={`du-pack huge r${best}`} onClick={open} disabled={stage === "tear"}>
            { }
            <img src="/cards/pack.webp?v=7" alt="Пак" draggable={false} />
            <i className="du-pack-tear" />
          </button>
          <p>{stage === "pack" ? "Нажмите, чтобы открыть" : ""}</p>
        </div>
      ) : (
        <div className="du-reveal">
          {cards.map((c, i) => (
            <div key={c.uid} className={`du-rv r${c.rank}${flipped.includes(i) ? " up" : ""}`} style={{ animationDelay: `${i * 0.1}s` }}>
              <div role="button" tabIndex={0} className="du-rv-in" onClick={() => flip(i)} onKeyDown={(e) => e.key === "Enter" && flip(i)}>
                <span className="du-rv-back">
                  { }
                  <img src="/cards/backs/rare.webp" alt="" draggable={false} />
                </span>
                <span className="du-rv-front">
                  <GameCard cardId={c.id} stats={false} live={c.rank >= 3} sizes="220px" />
                </span>
              </div>
              {flipped.includes(i) ? <em className={`du-rv-lbl r${c.rank}`}>{RANKS[c.rank].name}</em> : null}
            </div>
          ))}
          {flipped.length === cards.length ? (
            <button type="button" className="du-btn du-reveal-done" onClick={onBack}>
              Забрать в коллекцию
            </button>
          ) : (
            <p className="du-reveal-hint">Нажимайте на карты, чтобы перевернуть</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================ Разделы карточек ============================ */

export type SecTab = "packs" | "forge" | "sharpen" | "battle" | "auction" | "trade" | "collection" | "progress" | "season" | "tiers";

export function Sections({ tab, onBack }: { tab: SecTab; onBack: () => void }) {
  return (
    <div className="du-screen du-arena du-sec">
      <Head kicker="Хроники Бесконечности" title="Карточки" onBack={onBack} />
      <div className="du-sec-in">
        <CardsApp initialTab={tab} embedded />
      </div>
    </div>
  );
}

/* ============================ Выбор колоды ============================ */

export function DeckSelect({
  path,
  diff,
  onDiff,
  onBack,
  onPlay,
  onEdit,
  onCollection,
}: {
  path: DuelPath;
  diff: "easy" | "normal" | "hard";
  onDiff: (d: "easy" | "normal" | "hard") => void;
  onBack: () => void;
  onPlay: () => void;
  onEdit: () => void;
  onCollection: () => void;
}) {
  const [mode, setMode] = useState<"pvp" | "ai">("ai");
  const [deck] = useState(() => randomDeck(hashStr(path.id)));
  const curve = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => deck.filter((c) => (n === 7 ? c.cost >= 7 : c.cost === n)).length);
  const max = Math.max(...curve, 1);
  const avg = (deck.reduce((a, c) => a + c.cost, 0) / deck.length).toFixed(1).replace(".", ",");
  const spells = deck.filter((c) => c.spell).length;
  const hero = cardDefOf(path.art);
  const DIFF = { easy: "Соперник ошибается — можно спокойно освоиться.", normal: "Честная игра: соперник меняется выгодно и бьёт в лицо.", hard: "Без ошибок: копит ульту и добивает при первом шансе." };
  return (
    <div className="du-screen du-dsel">
      <div className="du-deck-bg" aria-hidden />
      <Head
        kicker="Хроники Бесконечности"
        title="Выбор колоды"
        onBack={onBack}
        right={
          <>
            <button type="button" className="du-deck-chip learn">
              <i><Svg name="cap" size={20} /></i>
              <span>
                <b>Обучение</b> · урок 1 из 3
                <small>3 пака в награду</small>
              </span>
              <em>›</em>
            </button>
            <span className="du-deck-chip">
              { }
              <img src="/duel/arena.webp" alt="" />
              <span>
                <small>Арена</small>
                <b>Ледяной зал</b>
              </span>
            </span>
            <button type="button" className="du-pill" onClick={onCollection}>
              <Svg name="album" size={16} /> Коллекция
            </button>
          </>
        }
      />
      <div className="du-deck-main">
        <div className="du-deck-cards">
          { }
          <img className="du-deck-back" src="/cards/backs/rare.webp" alt="" />
          <div className="du-deck-hero">
            <GameCard cardId={path.art} stats={false} sizes="420px" live />
          </div>
        </div>
        <div className="du-deck-info">
          <p className="du-deck-k" style={{ color: path.color }}>
            <Svg name="pen" size={14} /> Ваша колода · Путь: {path.name}
          </p>
          <h2>
            Моя колода
            <br />· {path.name}
          </h2>
          <p className="du-deck-motto">{path.motto}</p>
          <div className="du-deck-curve">
            <div className="du-curve">
              {curve.map((n, i) => (
                <span key={i}>
                  <i>
                    <i style={{ height: `${(n / max) * 100}%` }} />
                  </i>
                  <small>{i === 7 ? "7+" : i}</small>
                </span>
              ))}
            </div>
            <p>
              <b>{deck.length} карт</b> · средняя стоимость {avg} · заклинаний {spells} · главная — {hero?.name}
            </p>
          </div>
          <div className="du-deck-btns">
            <button type="button" className="du-btn big" onClick={onPlay}>
              В бой
            </button>
            <button type="button" className="du-pill big" onClick={onEdit}>
              <Svg name="pen" size={16} /> Изменить колоду
            </button>
            <button type="button" className="du-pill big sq" aria-label="Ещё">
              <Svg name="dots" size={20} />
            </button>
          </div>
          <div className="du-deck-sep" />
          <div className="du-seg wide">
            <button type="button" className={mode === "pvp" ? "on" : ""} onClick={() => setMode("pvp")}>
              <Svg name="swords" size={16} /> Против игрока
            </button>
            <button type="button" className={mode === "ai" ? "on" : ""} onClick={() => setMode("ai")}>
              <Svg name="robot" size={16} /> Против ИИ
            </button>
          </div>
          {mode === "ai" ? (
            <>
              <button type="button" className="du-deck-row">
                <i><Svg name="shuffle" size={18} /></i>
                <span>
                  <small>Соперник</small>
                  <b>Случайный</b>
                  <em>любая колода, кроме вашей</em>
                </span>
                <em className="du-deck-go">›</em>
              </button>
              <div className="du-deck-diff">
                <span>Сложность</span>
                <div className="du-seg">
                  {(
                    [
                      ["easy", "Лёгкий"],
                      ["normal", "Обычный"],
                      ["hard", "Сильный"],
                    ] as const
                  ).map(([v, l]) => (
                    <button key={v} type="button" className={diff === v ? "on" : ""} onClick={() => onDiff(v)}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <p className="du-deck-hint">{DIFF[diff]}</p>
            </>
          ) : (
            <div className="du-deck-row static">
              <i><Svg name="users" size={22} /></i>
              <span>
                <small>Обычный бой</small>
                <b>Поиск живого соперника</b>
                <em>Пока в прототипе — сыграете с ИИ того же уровня</em>
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="du-deck-list">
        <p>
          Мои колоды <b>1</b>
        </p>
        <div>
          <button type="button" className="du-deck-mini on">
            { }
            <img src={`/api/cards/art/${path.art}?w=200`} alt="" />
            <b>Моя колода · {path.name}</b>
            <small>Путь: {path.name}</small>
          </button>
          <button type="button" className="du-deck-mini add" onClick={onEdit}>
            <span>＋</span>
            <b>Новая колода</b>
            <small>из своих карт</small>
          </button>
        </div>
      </div>
    </div>
  );
}

function hashStr(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
