"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { cardDef } from "@/lib/cards/catalog";
import { RANKS } from "@/lib/cards/config";
import { DuelCardView } from "./DuelCardView";
import { GameCard } from "../cards/GameCard";
import { CurArt, Ico } from "../cards/icons";
import { BoosterOpen, Challenge, Collection, DeckSelect, HIST_KEY, PathSelect, Rating, Tasks, readHistory } from "./Screens";
import { SectionPage, type SecId } from "./sections";
import { arenaFilter, readEquip } from "./equip";
import { RAID, readPve, today, writePve, type Stage } from "./pve";
import { ensureLoaded, useCards } from "@/lib/cards/client";
import type { DuelOpts } from "./engine";
import { TabIco } from "../cards/icons";
import { PATHS, type DuelPath } from "./paths";
import { BATTLE_TRACK, MENU_TRACK, playDuelMusic, readDuelMusicLevel, stopDuelMusic } from "./music";
import { uxPlay } from "@/lib/cards/battle-audio";
import {
  HERO_HP,
  KEYWORDS,
  POWER_COST,
  ULT_MAX,
  ULT_EFFECT,
  aiStep,
  heroPower,
  heroUltimate,
  ultName,
  attack,
  canPlay,
  endTurn,
  mulligan,
  newDuel,
  play,
  validTargets,
  type Duel,
  type DuelCard,
  type FxEvent,
} from "./engine";
import { BACKS } from "@/lib/cards/duel-shop";
import { CardBack } from "./CardBack";
import { Result } from "./Result";
import { Svg } from "./Svg";
import "./duel.css";

/** Прототип «Битвы вселенных»: лобби → бой против ИИ на картах каталога */
type Scr = "lobby" | "deck" | "battle" | "paths" | "rating" | "challenge" | "collection" | "tasks" | "booster" | "sections";
const SECS: [SecId, string][] = [
  ["forge", "Кузница"],
  ["sharpen", "Заточка"],
  ["campaign", "Кампания"],
  ["raid", "Рейд"],
  ["auction", "Аукцион"],
  ["trade", "Обмен"],
  ["collection", "Коллекция"],
  ["progress", "Прогресс"],
  ["season", "Сезон"],
  ["tiers", "Тир-лист"],
  ["shop", "Магазин"],
];
const OWN_KEY = "anigalaxy:duel-owned";

export function DuelApp() {
  const [screen, setScreen] = useState<Scr>("lobby");
  const [path, setPath] = useState<DuelPath>(PATHS[1]);
  const [sec, setSec] = useState<SecId>("packs");
  const [pve, setPve] = useState<{ opts: DuelOpts; stage?: Stage; back: SecId } | null>(null);
  const [diff, setDiff] = useState<Diff>("easy");
  const [owned, setOwned] = useState<Set<string>>(() => new Set());
  // Игра — поверх всего сайта: рендерим в body, вне контекстов наложения страницы
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    const t = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(OWN_KEY);
        setOwned(new Set(raw ? (JSON.parse(raw) as string[]) : ["tanjiro-kamado", "naruto-uzumaki", "frieren", "levi", "makima"]));
      } catch {
        /* приватный режим */
      }
    }, 0);
    return () => {
      window.clearTimeout(t);
      document.documentElement.style.overflow = "";
    };
  }, []);
  // Музыка: меню в лобби, разделах и на выборе колоды, трек боя — в бою. Громкость — из общих настроек.
  const [musicTick, setMusicTick] = useState(0);
  useEffect(() => {
    const onChange = () => setMusicTick((t) => t + 1);
    window.addEventListener("duel-settings", onChange);
    return () => window.removeEventListener("duel-settings", onChange);
  }, []);
  useEffect(() => {
    playDuelMusic(screen === "battle" ? BATTLE_TRACK : MENU_TRACK, readDuelMusicLevel());
  }, [screen, musicTick]);
  useEffect(() => () => stopDuelMusic(), []);
  const addOwned = (ids: string[]) =>
    setOwned((o) => {
      const n = new Set([...o, ...ids]);
      try {
        localStorage.setItem(OWN_KEY, JSON.stringify([...n]));
      } catch {
        /* приватный режим */
      }
      return n;
    });
  if (!mounted) return null;
  const go = (s: Scr) => () => setScreen(s);
  const back = go("lobby");
  const view =
    screen === "battle" ? (
      <Battle
        onExit={() => {
          if (pve) {
            setSec(pve.back);
            setPve(null);
            setScreen("sections");
          } else back();
        }}
        path={path}
        diff={pve ? "hard" : diff}
        opts={pve?.opts}
        onFinish={(d) => {
          if (!pve) return;
          const sv = readPve();
          if (d.mode === "campaign" && d.winner === "me" && pve.stage && !sv.done.includes(pve.stage.id)) sv.done.push(pve.stage.id);
          if (d.mode === "raid") {
            const dmg = Math.max(0, d.foeMaxHp - Math.max(0, d.foe.hp));
            if (sv.raid.day !== today()) sv.raid = { ...sv.raid, day: today(), tries: 0 };
            sv.raid.tries += 1;
            sv.raid.best = Math.max(sv.raid.best, dmg);
            sv.raid.total += dmg;
          }
          writePve(sv);
        }}
      />
    ) : screen === "deck" ? (
      <DeckSelect path={path} diff={diff} onDiff={setDiff} onBack={back} onPlay={go("battle")} onEdit={go("paths")} onCollection={go("collection")} />
    ) : screen === "paths" ? (
      <PathSelect
        onBack={back}
        onPick={(p) => {
          setPath(p);
          setScreen("lobby");
        }}
      />
    ) : screen === "rating" ? (
      <Rating onBack={back} owned={owned} />
    ) : screen === "challenge" ? (
      <Challenge onBack={back} />
    ) : screen === "collection" ? (
      <Collection onBack={back} owned={owned} />
    ) : screen === "tasks" ? (
      <Tasks onBack={back} onPlay={go("battle")} />
    ) : screen === "sections" ? (
      <SectionPage
        id={sec}
        onBack={back}
        onNav={(t) => setSec(t)}
        onPlay={(opts, stage) => {
          setPve({ opts, stage, back: sec });
          setScreen("battle");
        }}
      />
    ) : screen === "booster" ? (
      <BoosterOpen onBack={back} onGot={addOwned} />
    ) : (
      <Lobby
        path={path}
        owned={owned.size}
        go={(s) => setScreen(s)}
        openSec={(t) => {
          setSec(t);
          setScreen("sections");
        }}
      />
    );
  return createPortal(view, document.body);
}

/* =============================== Лобби =============================== */

function Lobby({ path, owned, go, openSec }: { path: DuelPath; owned: number; go: (s: Scr) => void; openSec: (t: SecId) => void }) {
  const [set, setSet] = useSettings();
  const [opts, setOpts] = useState(false);
  const [mode, setMode] = useState<"normal" | "rating" | "hardcore">("normal");
  const { state: cs } = useCards();
  useEffect(() => ensureLoaded(), []);
  const [pv] = useState(readPve);
  const music = set.sound && set.music > 0;
  const toggleMusic = () => setSet((x) => ({ ...x, sound: !music, music: !music && x.music === 0 ? 50 : x.music }));
  const games = readHistory().filter((h) => h.mode === "normal").length;
  const campDone = pv.done.length;
  const raidLeft = pv.raid.day === today() ? RAID.attemptsPerDay - pv.raid.tries : RAID.attemptsPerDay;
  const tasks = [
    { id: "itachi-uchiha", t: "Дважды разменяйтесь в одном ходу", p: 0, g: 2 },
    { id: "monkey-d-luffy", t: "Победите, разыграв главную карту", p: 0, g: 1 },
    { id: "sung-jinwoo", t: "Победите с 5 здоровья или меньше", p: 0, g: 1 },
  ];
  const MODES = [
    { id: "normal" as const, name: "Обычный", sub: "Без ставки · соперник по силе", lock: "" },
    { id: "rating" as const, name: "Рейтинг", sub: "Лиги от Дерева до Вершины", lock: games < 10 ? `После 10 обычных боёв · ${games}/10` : "" },
    { id: "hardcore" as const, name: "Адский режим", sub: "Колода на кону", lock: "Сначала пройдите обучение" },
  ];
  const m = MODES.find((x) => x.id === mode)!;
  return (
    <div className="du-lobby lb">
      <div className="du-lobby-bg" aria-hidden />
      <span className="du-sparks" aria-hidden>
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-i * 0.7}s` }} />
        ))}
      </span>

      <header className="lb-top">
        <div className="lb-brand">
          <i>
            <Svg name="swords" size={18} />
          </i>
          <span>
            <b>Хроники Бесконечности</b>
            <small>Сезон «Зимняя сказка» · бета</small>
          </span>
        </div>
        <div className="lb-top-r">
          {cs ? (
            <button type="button" className="lb-wallet" title="Магазин" onClick={() => openSec("shop")}>
              <span title="Жетоны паков">
                <CurArt k="packs" size={22} /> {cs.wallet.packs}
              </span>
              <span title="Алмазы">
                <CurArt k="diamonds" size={22} /> {cs.wallet.diamonds.toLocaleString("ru-RU")}
              </span>
              <span title="Пыль">
                <CurArt k="dust" size={22} /> {cs.wallet.dust.toLocaleString("ru-RU")}
              </span>
              <i className="lb-wallet-plus">
                <Svg name="plus" size={13} />
              </i>
            </button>
          ) : null}
          <button type="button" className={`lb-ico${music ? " on" : ""}`} aria-label="Музыка" onClick={toggleMusic}>
            <Svg name={music ? "music" : "mute"} />
          </button>
          <button type="button" className="lb-ico" aria-label="Настройки" onClick={() => setOpts(true)}>
            <Svg name="gear" />
          </button>
          <Link href="/cards" className="lb-back">
            <Svg name="back" size={16} /> На сайт
          </Link>
        </div>
      </header>

      <section className="lb-left">
        <p className="lb-kicker">Карточные бои AniGalaxy</p>
        <h1 className="lb-title">
          Хроники
          <br />
          <span>Бесконечности</span>
        </h1>
        <p className="lb-tag">Соберите колоду из героев 499 аниме, выберите путь и докажите, чья вселенная сильнее.</p>

        <div className="lb-play">
          <div className="lb-modes" role="tablist">
            {MODES.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={mode === x.id} className={`${mode === x.id ? "on" : ""}${x.lock ? " lock" : ""} ${x.id}`} onClick={() => setMode(x.id)}>
                {x.lock ? <Svg name="lock" size={13} /> : null}
                {x.name}
              </button>
            ))}
          </div>
          <div className="lb-deck">
            <div className="lb-deck-card">
              <GameCard cardId={path.art} stats={false} sizes="120px" />
            </div>
            <div className="lb-deck-info">
              <small style={{ color: path.color }}>
                {path.icon} Путь: {path.name}
              </small>
              <b>Моя колода</b>
              <span>
                20 карт · приём «{path.power.name}»
              </span>
              <em>{path.passive.name}: {path.passive.text}</em>
            </div>
            <button type="button" className="lb-deck-ch" onClick={() => go("paths")}>
              <Svg name="pen" size={15} /> Сменить
            </button>
          </div>
          <button type="button" className={`lb-cta ${mode}`} disabled={!!m.lock} onClick={() => (mode === "normal" ? go("deck") : go("rating"))}>
            <span>
              <b>{m.lock ? m.name : "В бой"}</b>
              <small>{m.lock || m.sub}</small>
            </span>
            <i>{m.lock ? <Svg name="lock" size={22} /> : <Svg name="swords" size={24} />}</i>
          </button>
          <div className="lb-quick">
            <button type="button" onClick={() => go("deck")}>
              <Svg name="robot" size={16} /> Против ИИ
            </button>
            <button type="button" onClick={() => go("challenge")}>
              <Svg name="users" size={16} /> Вызвать друга
            </button>
            <button type="button" onClick={() => go("deck")}>
              <Svg name="cap" size={16} /> Обучение
            </button>
            <button type="button" onClick={() => go("rating")}>
              <Svg name="trophy" size={16} /> Рейтинг
            </button>
          </div>
        </div>
      </section>

      <aside className="lb-right">
        <button type="button" className="lb-quest" onClick={() => go("tasks")}>
          <div className="lb-quest-h">
            <b>Задания дня</b>
            <small>новые через 18 ч</small>
          </div>
          {tasks.map((t) => (
            <div key={t.t} className="lb-quest-row">
              { }
              <img src={`/api/cards/art/${t.id}?w=80`} alt="" />
              <span>
                {t.t}
                <i>
                  <i style={{ width: `${(t.p / t.g) * 100}%` }} />
                </i>
              </span>
              <b>
                {t.p}/{t.g}
              </b>
            </div>
          ))}
          <div className="lb-crowns">
            <span>
              {[0, 1, 2, 3, 4].map((k) => (
                <Svg key={k} name="crown" size={16} />
              ))}
            </span>
            <small>ещё 5 корон до пака</small>
            { }
            <img src="/cards/pack.webp?v=7" alt="" />
          </div>
        </button>

        <div className="lb-events">
          <button type="button" className="lb-ev camp" onClick={() => openSec("campaign")}>
            { }
            <img src="/api/cards/art/tanjiro-kamado?w=640" alt="" />
            <span>
              <small>
                <Svg name="flag" size={13} /> Кампания
              </small>
              <b>Путь через миры</b>
              <em>
                {campDone} из 15 этапов
                <i>
                  <i style={{ width: `${(campDone / 15) * 100}%` }} />
                </i>
              </em>
            </span>
          </button>
          <button type="button" className="lb-ev raid" onClick={() => openSec("raid")}>
            { }
            <img src={`/api/cards/art/${RAID.boss}?w=640`} alt="" />
            <span>
              <small>
                <Svg name="fire" size={13} /> Рейд-босс недели
              </small>
              <b>{RAID.name}</b>
              <em>
                Попыток сегодня: {raidLeft} из {RAID.attemptsPerDay}
              </em>
            </span>
          </button>
          <button type="button" className="lb-ev shop" onClick={() => openSec("shop")}>
            { }
            <img src="/cards/shop-bg.webp" alt="" />
            <div className="lb-shop-fan" aria-hidden>
              <CardBack look={BACKS[1].look} />
              <CardBack look={BACKS[0].look} />
              <CardBack look={BACKS[4].look} />
            </div>
            <span>
              <small>
                <Svg name="coin" size={13} /> Лавка героев
              </small>
              <b>Магазин</b>
              <em>Карточки дня · поля · обложки</em>
            </span>
          </button>
        </div>
      </aside>

      <nav className="lb-dock" aria-label="Разделы">
        <button type="button" className="lb-dock-coll" onClick={() => go("collection")}>
          <b>{owned}</b>
          <small>/ 499 героев</small>
        </button>
        <i className="lb-dock-sep" />
        {SECS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => openSec(id)}>
            <span>{id === "campaign" ? <Svg name="flag" size={20} /> : id === "raid" ? <Svg name="fire" size={20} /> : id === "shop" ? <Svg name="coin" size={20} /> : <TabIco id={id} size={20} />}</span>
            {label}
          </button>
        ))}
      </nav>
      {opts ? <BattleMenu set={set} onSet={setSet} onClose={() => setOpts(false)} /> : null}
    </div>
  );
}

/* =============================== Бой =============================== */

type Float = { id: number; target: string; text: string; kind: "dmg" | "heal" | "shield" };

export type Diff = "easy" | "normal" | "hard";
type Settings = { quality: "ultra" | "high" | "low"; sound: boolean; vol: number; sfx: number; music: number; flash: boolean; speed: 1 | 1.5 | 2 };
const SET_KEY = "anigalaxy:duel-settings";
const DEF_SET: Settings = { quality: "ultra", sound: true, vol: 100, sfx: 100, music: 50, flash: true, speed: 1 };
type FxName = Parameters<typeof uxPlay>[0];
/** Звуки боя играют, только если в настройках включены звук и эффекты */
const playFx = (name: FxName, s: Settings) => {
  if (s.sound && s.sfx > 0) uxPlay(name);
};
const CLS_NAME: Record<string, string> = { warrior: "Воин", mage: "Маг", tank: "Танк", assassin: "Убийца", support: "Поддержка" };

/** Настройки игры: общие для лобби и боя, хранятся в браузере */
function useSettings(): [Settings, (f: (s: Settings) => Settings) => void] {
  const [set, setSet] = useState<Settings>(DEF_SET);
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(SET_KEY);
        if (raw) setSet({ ...DEF_SET, ...(JSON.parse(raw) as Partial<Settings>) });
      } catch {
        /* приватный режим */
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, []);
  const update = useCallback((f: (s: Settings) => Settings) => {
    setSet((x) => {
      const n = f(x);
      try {
        localStorage.setItem(SET_KEY, JSON.stringify(n));
      } catch {
        /* приватный режим */
      }
      // сообщаем корню игры, чтобы музыка сразу подхватила громкость
      queueMicrotask(() => window.dispatchEvent(new Event("duel-settings")));
      return n;
    });
  }, []);
  return [set, update];
}

function Battle({ onExit, path, diff = "normal", opts, onFinish }: { onExit: () => void; path: DuelPath; diff?: Diff; opts?: DuelOpts; onFinish?: (d: Duel) => void }) {
  const [d, setD] = useState<Duel>(() => newDuel("Вы", path, opts));
  const [intro, setIntro] = useState(true);
  const [menu, setMenu] = useState(false);
  const [cut, setCut] = useState<{ k: number; kind: "ult" | "spell"; name: string; hero?: string; side: "me" | "foe" } | null>(null);
  const [set, setSet] = useSettings();
  const setRef = useRef(set);
  useEffect(() => {
    setRef.current = set;
  }, [set]);
  const spd = useRef(1);
  useEffect(() => {
    spd.current = set.speed;
  }, [set]);
  useEffect(() => {
    if (!intro) return;
    const t = window.setTimeout(() => setIntro(false), 3800);
    return () => window.clearTimeout(t);
  }, [intro]);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms / spd.current));
  const [best, setBest] = useState(0);
  const lastFoe = useRef(1e9);
  useEffect(() => {
    const hit = lastFoe.current < 1e9 ? lastFoe.current - d.foe.hp : 0;
    if (hit > 0) setBest((b) => Math.max(b, hit));
    lastFoe.current = d.foe.hp;
  }, [d.foe.hp]);
  const [swap, setSwap] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [peek, setPeekRaw] = useState<DuelCard | null>(null);
  const [peekAt, setPeekAt] = useState<{ x: number; y: number; side: "r" | "l" } | null>(null);
  const setPeek = useCallback((c: DuelCard | null) => {
    setPeekRaw(c);
    if (!c) return;
    const el = document.querySelector<HTMLElement>(`[data-uid="${c.uid}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const right = r.right + 344 < window.innerWidth;
    setPeekAt({ x: right ? r.right + 10 : r.left - 10, y: Math.min(Math.max(r.top + r.height / 2, 190), window.innerHeight - 190), side: right ? "r" : "l" });
  }, []);
  const [peekHero, setPeekHero] = useState<"me" | "foe" | null>(null);
  const [floats, setFloats] = useState<Float[]>([]);
  const [banner, setBanner] = useState<{ k: number; text: string; sub: string } | null>(null);
  const [dying, setDying] = useState<string[]>([]);
  const [fresh, setFresh] = useState<string[]>([]);
  const busy = useRef(false);
  const dRef = useRef(d);
  const root = useRef<HTMLDivElement>(null);
  const fid = useRef(0);

  useEffect(() => {
    dRef.current = d;
  }, [d]);

  /** Проигрываем события: выпад атакующего, всплывающие цифры, гибель */
  const runFx = useCallback(async (fx: FxEvent[], next: Duel) => {
    const el = (id: string) => root.current?.querySelector<HTMLElement>(`[data-uid="${id}"]`);
    for (const e of fx) {
      if (e.t === "attack") {
        const a = el(e.from);
        const b = el(e.to);
        if (a && b) {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          const dx = rb.left + rb.width / 2 - (ra.left + ra.width / 2);
          const dy = rb.top + rb.height / 2 - (ra.top + ra.height / 2);
          await a.animate(
            [
              { transform: "translate(0,0) scale(1)", zIndex: 50 },
              { transform: `translate(${dx * 0.12}px,${dy * 0.12}px) scale(1.12)`, offset: 0.25, zIndex: 50 },
              { transform: `translate(${dx * 0.86}px,${dy * 0.86}px) scale(1.08)`, offset: 0.55, zIndex: 50 },
              { transform: "translate(0,0) scale(1)", zIndex: 50 },
            ],
            { duration: 560 / spd.current, easing: "cubic-bezier(.4,0,.2,1)" },
          ).finished;
          b.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 260 });
        }
      } else if (e.t === "dmg" || e.t === "heal" || e.t === "shield") {
        playFx(e.t === "dmg" ? "hit" : e.t === "heal" ? "heal" : "shield", setRef.current);
        const id = ++fid.current;
        const text = e.t === "dmg" ? `-${e.n}` : e.t === "heal" ? `+${e.n}` : "Щит!";
        const target = e.t === "shield" ? e.uid : e.target;
        setFloats((f) => [...f, { id, target, text, kind: e.t }]);
        window.setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1100);
      } else if (e.t === "death") {
        playFx("ko", setRef.current);
        setDying((x) => [...x, e.uid]);
      } else if (e.t === "turn") {
        setBanner({ k: Date.now(), text: e.side === "me" ? "Ваш ход" : "Ход соперника", sub: `Ход ${e.turn}` });
        window.setTimeout(() => setBanner(null), 1300);
      } else if (e.t === "summon") {
        playFx("cast", setRef.current);
        setCut({ k: Date.now(), kind: "spell", name: e.name, side: e.side });
        await new Promise((r) => setTimeout(r, 700 / spd.current));
        setCut(null);
      } else if (e.t === "spell" || e.t === "ult") {
        playFx(e.t === "ult" ? "ult" : "cast", setRef.current);
        setCut({ k: Date.now(), kind: e.t, name: e.name, hero: e.t === "ult" ? e.hero : undefined, side: e.side });
        await new Promise((r) => setTimeout(r, (e.t === "ult" ? 1500 : 800) / spd.current));
        setCut(null);
      } else if (e.t === "play") {
        playFx("reveal0", setRef.current);
        setFresh((x) => [...x, e.uid]);
        window.setTimeout(() => setFresh((x) => x.filter((u) => u !== e.uid)), 700);
      }
    }
    if (fx.some((e) => e.t === "death")) await new Promise((r) => setTimeout(r, 520 / spd.current));
    setDying([]);
    setD(next);
  }, []);

  const apply = useCallback(
    async (r: { d: Duel; fx: FxEvent[] }) => {
      // карту на стол показываем сразу, чтобы анимация шла по новому элементу
      if (r.fx.some((e) => e.t === "play" || e.t === "turn")) setD(r.d);
      await new Promise((res) => requestAnimationFrame(() => res(null)));
      await runFx(r.fx, r.d);
    },
    [runFx],
  );

  /* ход ИИ */
  useEffect(() => {
    if (d.phase !== "play" || d.active !== "foe" || busy.current || menu) return;
    busy.current = true;
    let cancelled = false;
    (async () => {
      await wait(1300);
      if (diff !== "easy" && !cancelled && dRef.current.foe.ult >= ULT_MAX) {
        await apply(heroUltimate(dRef.current, "foe"));
        await wait(500);
      }
      for (let i = 0; i < 20 && !cancelled; i++) {
        const cur = dRef.current;
        if (cur.phase !== "play") break;
        let step = aiStep(cur);
        // лёгкий соперник ошибается: бьёт в случайную цель
        if (diff === "easy" && step?.kind === "attack" && Math.random() < 0.5) {
          const ts = validTargets(cur, "foe");
          step = { ...step, to: ts[Math.floor(Math.random() * ts.length)] };
        }
        if (!step) break;
        const r = step.kind === "play" ? play(cur, "foe", step.uid) : attack(cur, "foe", step.uid, step.to!);
        if (r.d === cur) break;
        await apply(r);
        await wait(650);
      }
      if (!cancelled && dRef.current.phase === "play" && !dRef.current.foe.powerUsed && dRef.current.foe.ki >= POWER_COST) {
        const r = heroPower(dRef.current, "foe");
        if (r.d !== dRef.current) {
          await apply(r);
          await wait(500);
        }
      }
      if (!cancelled && dRef.current.phase === "play") await apply(endTurn(dRef.current));
      busy.current = false;
    })();
    return () => {
      cancelled = true;
      busy.current = false;
    };
     
  }, [d.active, d.phase, d.turn, apply, menu, diff]);

  const saved = useRef(false);
  useEffect(() => {
    if (d.phase !== "over") {
      saved.current = false;
      return;
    }
    if (saved.current) return;
    saved.current = true;
    playFx(d.winner === "me" ? "win" : "lose", setRef.current);
    try {
      const list = readHistory();
      onFinish?.(d);
      list.push({ at: Date.now(), win: d.winner === "me", mode: "normal", foe: cardDef(d.foe.heroCard)?.name ?? "ИИ", hero: d.me.heroCard, turns: d.turn });
      localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(-60)));
    } catch {
      /* приватный режим */
    }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- запись один раз на окончание боя
  }, [d.phase, d.winner, d.foe.heroCard, d.me.heroCard, d.turn]);

  const myTurn = d.phase === "play" && d.active === "me";
  const targets = sel ? validTargets(d, "me") : [];

  const clickHand = (c: DuelCard) => {
    if (!myTurn || busy.current) return;
    if (canPlay(d, "me", c)) {
      setSel(null);
      void apply(play(d, "me", c.uid));
    }
  };
  const clickMine = (c: DuelCard) => {
    if (!myTurn) return;
    setSel(c.ready && c.atk > 0 ? (sel === c.uid ? null : c.uid) : null);
  };
  const clickTarget = (uid: string) => {
    if (!sel || !targets.includes(uid)) return;
    const from = sel;
    setSel(null);
    void apply(attack(d, "me", from, uid));
  };

  const floatsFor = (uid: string) =>
    floats.filter((f) => f.target === uid).map((f) => (
      <span key={f.id} className={`du-float ${f.kind}`}>
        {f.text}
      </span>
    ));

  const hero = (who: "me" | "foe") => {
    const s = d[who];
    const def = cardDef(s.heroCard);
    const id = `hero-${who}`;
    const targetable = who === "foe" && targets.includes(id);
    return (
      <div className={`du-hero ${who}`}>
        <button type="button" data-uid={id} className={`du-hero-card${targetable ? " target" : ""}`} onClick={() => clickTarget(id)} onMouseEnter={() => setPeekHero(who)} onMouseLeave={() => setPeekHero(null)}>
          <GameCard cardId={s.heroCard} stats={false} sizes="240px" live />
          {floatsFor(id)}
        </button>
        <button
          type="button"
          className={`du-ult${s.ult >= ULT_MAX ? " full" : ""}`}
          disabled={who !== "me" || !myTurn || s.ult < ULT_MAX}
          onClick={() => who === "me" && void apply(heroUltimate(d, "me"))}
          title={`${ultName(s.heroCard, s.heroCls)}: ${ULT_EFFECT[s.heroCls]}`}
        >
          <span className="du-ult-pips">
            {Array.from({ length: ULT_MAX }, (_, i) => (
              <i key={i} className={i < s.ult ? "on" : ""} />
            ))}
          </span>
          <b>{s.ult >= ULT_MAX ? "Ульта" : "Ульта"}</b>
        </button>
        <div className="du-hero-tag">
          <b className={`du-hp${s.hp <= 10 ? " low" : ""}`}>{s.hp}</b>
          <span>
            <small>{s.path}</small>
            <em>{who === "me" ? s.name : def?.name ?? s.name}</em>
          </span>
        </div>
        <i className="du-hpbar">
          <i style={{ width: `${Math.max(0, Math.min(100, (s.hp / (who === "foe" ? d.foeMaxHp : HERO_HP)) * 100))}%` }} />
        </i>
      </div>
    );
  };

  const kiBar = (who: "me" | "foe") => {
    const s = d[who];
    return (
      <div className={`du-ki ${who}${who === d.active ? " on" : ""}`}>
        <b>{s.ki}</b>
        <span>/{s.maxKi}</span>
        <span className="du-gems">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} className={i < s.ki ? "full" : i < s.maxKi ? "used" : ""} />
          ))}
        </span>
      </div>
    );
  };

  return (
    <div className={`du-battle q-${set.quality}${set.flash ? "" : " no-flash"}`} ref={root} style={{ "--spd": set.speed } as CSSProperties}>
      <div className="du-board-bg" aria-hidden style={{ filter: arenaFilter(readEquip().arena) }} />
      <div className="du-bar">
        <button type="button" className="du-pill" onClick={onExit}>
          ⇤ Выйти из боя
        </button>
        <button type="button" className="du-ico" aria-label="Звук" onClick={() => setSet((x) => ({ ...x, sound: !x.sound }))}>
          <Svg name={set.sound ? "vol" : "mute"} />
        </button>
        <button type="button" className="du-ico" aria-label="Меню" onClick={() => setMenu(true)}>
          <Svg name="menu" />
        </button>
      </div>

      {d.mode === "raid" && d.phase === "play" ? (
        <div className="du-raid-turns">
          <small>Рейд</small>
          <b>
            Ход {Math.min(d.turn, d.turnLimit)} из {d.turnLimit}
          </b>
          <span>Урон: {Math.max(0, d.foeMaxHp - d.foe.hp)}</span>
        </div>
      ) : null}
      {hero("foe")}
      {hero("me")}
      {kiBar("foe")}
      {kiBar("me")}
      <div className="du-pile foe">
        <span>{d.foe.deck.length}</span>
      </div>
      <div className="du-pile me">
        <span>{d.me.deck.length}</span>
      </div>

      {/* рука соперника рубашкой */}
      <div className="du-foehand">
        {d.foe.hand.map((c) => (
          <DuelCardView key={c.uid} card={c} size="sm" hidden />
        ))}
      </div>

      <div className="du-mid" />
      <div className="du-row foe">
        {d.foe.board.map((c) => (
          <div key={c.uid} className="du-slot">
            <DuelCardView
              card={c}
              size="md"
              state={`${targets.includes(c.uid) ? "target" : ""}${dying.includes(c.uid) ? " dying" : ""}${fresh.includes(c.uid) ? " fresh" : ""}${c.kw.includes("taunt") ? " taunt" : ""}`}
              onClick={() => clickTarget(c.uid)}
              onHover={setPeek}
            />
            {floatsFor(c.uid)}
          </div>
        ))}
      </div>
      <div className="du-row me">
        {d.me.board.map((c) => (
          <div key={c.uid} className="du-slot">
            <DuelCardView
              card={c}
              size="md"
              state={`${myTurn && c.ready && c.atk > 0 ? "ready" : "sleep"}${sel === c.uid ? " sel" : ""}${dying.includes(c.uid) ? " dying" : ""}${fresh.includes(c.uid) ? " fresh" : ""}${c.kw.includes("taunt") ? " taunt" : ""}`}
              onClick={() => clickMine(c)}
              onHover={setPeek}
            />
            {floatsFor(c.uid)}
          </div>
        ))}
      </div>

      <button
        type="button"
        className={`du-power${myTurn && !d.me.powerUsed && d.me.ki >= POWER_COST ? " on" : ""}`}
        disabled={!myTurn || d.me.powerUsed || d.me.ki < POWER_COST}
        onClick={() => void apply(heroPower(d, "me"))}
        title={path.power.text}
      >
        <b>{POWER_COST}</b>
        <span>
          <small>Приём героя</small>
          {path.power.name}
        </span>
      </button>

      <button type="button" className={`du-end${myTurn ? " on" : ""}`} disabled={!myTurn} onClick={() => myTurn && void apply(endTurn(d))}>
        {myTurn ? "Завершить ход" : "Ход соперника"} <span>›</span>
      </button>

      <div className="du-hand">
        {d.me.hand.map((c, i) => {
          const n = d.me.hand.length;
          const rot = (i - (n - 1) / 2) * 6;
          const lift = Math.abs(i - (n - 1) / 2) * 6;
          return (
            <div key={c.uid} className="du-handslot" style={{ transform: `rotate(${rot}deg) translateY(${lift}px)` }}>
              <DuelCardView card={c} size="lg" state={canPlay(d, "me", c) && myTurn ? "playable" : ""} onClick={() => clickHand(c)} onHover={setPeek} />
            </div>
          );
        })}
      </div>

      {peek && d.phase !== "mulligan" ? <Peek at={peekAt} card={peek} onBoard={[...d.me.board, ...d.foe.board].some((c) => c.uid === peek.uid)} kiShort={d.me.hand.some((c) => c.uid === peek.uid) && peek.cost > d.me.ki ? d.me.ki : null} /> : null}
      {peekHero && !peek && d.phase !== "mulligan" ? <HeroPeek s={d[peekHero]} who={peekHero} /> : null}

      {cut ? (
        <div key={cut.k} className={`du-cut ${cut.kind} ${cut.side}`}>
          {cut.kind === "ult" && cut.hero ? (
            <>
              <div className="du-cut-band" />
              { }
              <img className="du-cut-art" src={`/api/cards/art/${cut.hero}?w=960`} alt="" />
              <div className="du-cut-txt">
                <small>{cut.side === "me" ? "Ваша ульта" : "Ульта соперника"}</small>
                <b>{cut.name}</b>
              </div>
            </>
          ) : (
            <div className="du-cut-spell">
              <small>{cut.side === "me" ? "Заклинание" : "Соперник читает заклинание"}</small>
              <b>{cut.name}</b>
            </div>
          )}
        </div>
      ) : null}

      {menu ? (
        <BattleMenu
          set={set}
          onSet={setSet}
          onClose={() => setMenu(false)}
          onSurrender={() => {
            setMenu(false);
            setD((x) => ({ ...x, phase: "over", winner: "foe" }));
          }}
        />
      ) : null}

      {intro && d.phase === "mulligan" ? (
        <div className="dvs" role="button" tabIndex={0} onClick={() => setIntro(false)} onKeyDown={() => setIntro(false)}>
          {(["me", "foe"] as const).map((side) => (
            <div key={side} className={`dvs-half ${side}`}>
              { }
              <img src={`/api/cards/art/${d[side].heroCard}?w=1280`} alt="" />
            </div>
          ))}
          <svg className="dvs-slash" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <line x1="56" y1="-2" x2="44" y2="102" vectorEffect="non-scaling-stroke" />
          </svg>
          <i className="dvs-wave" aria-hidden />
          <div className="dvs-vs" aria-hidden>
            <span>V</span>
            <span>S</span>
          </div>
          {(["me", "foe"] as const).map((side) => {
            const def = cardDef(d[side].heroCard);
            const rk = RANKS[def?.rank ?? 0];
            return (
              <div key={side} className={`dvs-slot ${side}`}>
                <div className="dvs-card">
                  <GameCard cardId={d[side].heroCard} stats={false} sizes="340px" live />
                </div>
                <div className="dvs-name">
                  <small>
                    <i /> {side === "me" ? "Вы" : "Соперник"}
                  </small>
                  <b>{def?.name}</b>
                  <span>
                    {side === "me" ? `Моя колода · ${d.me.path}` : `ИИ · ${diff === "easy" ? "Лёгкий" : diff === "hard" ? "Сильный" : "Обычный"}`}
                    <em style={{ background: rk.color }} />
                    {rk.name}
                  </span>
                </div>
              </div>
            );
          })}
          <p className="dvs-skip">Нажмите, чтобы пропустить</p>
        </div>
      ) : null}

      {banner ? (
        <div key={banner.k} className="du-banner">
          <b>{banner.text}</b>
          <small>{banner.sub}</small>
        </div>
      ) : null}

      {d.phase === "mulligan" && !intro ? (
        <div className="du-mull">
          <p className="du-mull-k">Начало боя</p>
          <h2>Вы ходите первым</h2>
          <p className="du-mull-s">Отметьте карты, которые хотите заменить.</p>
          <div className="du-mull-cards">
            {d.me.hand.map((c) => (
              <div key={c.uid} className={`du-mull-c${swap.includes(c.uid) ? " x" : ""}`}>
                <DuelCardView card={c} size="xl" onClick={() => setSwap((s) => (s.includes(c.uid) ? s.filter((u) => u !== c.uid) : [...s, c.uid]))} />
              </div>
            ))}
          </div>
          <p className="du-mull-s">{swap.length ? `Заменить карт: ${swap.length}` : "Оставить все карты"}</p>
          <button type="button" className="du-btn" onClick={() => void apply(mulligan(d, swap))}>
            Готово
          </button>
        </div>
      ) : null}

      {d.phase === "over" ? (
        <Result
          d={d}
          best={best}
          again={() => {
            setD(newDuel("Вы", path, opts));
            setSwap([]);
            setIntro(true);
            setBest(0);
            lastFoe.current = 1e9;
          }}
          exit={onExit}
          againLabel={d.mode === "normal" ? "Ещё бой" : "Повторить"}
          exitLabel={d.mode === "campaign" ? "К карте" : d.mode === "raid" ? "К боссу" : "В лобби"}
          sub={
            d.mode === "raid"
              ? `Вы нанесли боссу урон за ${Math.min(d.turn, RAID.turns)} ходов`
              : d.winner === "me"
                ? d.mode === "campaign"
                  ? "Этап пройден — открыт следующий"
                  : "Герой соперника повержен"
                : "В этот раз соперник оказался сильнее. Реванш?"
          }
        />
      ) : null}
    </div>
  );
}

function Peek({ card, kiShort, onBoard, at }: { card: DuelCard; kiShort: number | null; onBoard: boolean; at: { x: number; y: number; side: "r" | "l" } | null }) {
  const r = RANKS[card.rank];
  const sp = card.spell;
  return (
    <aside className={`du-peek du-peek2 ${at?.side ?? "r"}`} style={at ? ({ left: at.x, top: at.y } as CSSProperties) : undefined}>
      {kiShort !== null ? (
        <p className="du-peek-warn">
          Не хватает маны: {kiShort} из {card.cost}
        </p>
      ) : null}
      <p className="du-peek-k">
        <span className="du-peek-dots">
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} className={i <= card.rank ? "on" : ""} style={{ background: i <= card.rank ? r.color : undefined }} />
          ))}
        </span>
        Класс {r.short} · {sp ? "Заклинание" : "Персонаж"}
      </p>
      <h3>{card.name}</h3>
      <p className="du-peek-s">{sp ? "Карта боя" : card.series}</p>
      {!sp ? (
        <p className="du-peek-cls">
          <b>{CLS_NAME[card.cls]}</b>
          <span> · {card.series}</span>
        </p>
      ) : null}
      <div className="du-peek-tiles">
        <span>
          <Ico name="bolt" size={16} />
          <b>{card.cost}</b>
          <small>Мана</small>
        </span>
        {sp ? null : (
          <>
            <span>
              <Ico name="sword" size={16} />
              <b>{card.atk}</b>
              <small>Атака</small>
            </span>
            <span>
              <Ico name="heart" size={16} />
              <b>
                {card.hp}
                {card.hp < card.maxHp ? <em>/{card.maxHp}</em> : null}
              </b>
              <small>Здоровье</small>
            </span>
          </>
        )}
      </div>
      {sp ? (
        <div className="du-peek-box">
          <b>Эффект</b>
          <span>{sp.desc}</span>
        </div>
      ) : null}
      {card.kw.length ? (
        <div className="du-peek-chips">
          {card.kw.map((k) => (
            <span key={k}>
              <i>{KEYWORDS[k].icon}</i> <b>{KEYWORDS[k].name}</b> {KEYWORDS[k].short}
            </span>
          ))}
        </div>
      ) : null}
      {card.kw.map((k) => (
        <p key={k} className="du-peek-line">
          <b>{KEYWORDS[k].name}.</b> {KEYWORDS[k].text}
        </p>
      ))}
      {card.ghost ? <p className="du-peek-line"><b>Призрак.</b> Поднят некромантом: 1/1, после гибели не восстаёт.</p> : null}
      {card.poison ? <p className="du-peek-line"><b>Отравлен.</b> Теряет {card.poison} здоровья в начале хода.</p> : null}
      {onBoard && !sp && !card.ready && card.hp > 0 && card.atk > 0 ? <p className="du-peek-n"><Svg name="hourglass" size={13} /> Готовится — атакует со следующего хода</p> : null}
      <p className="du-peek-f">
        <span>
          <i style={{ background: r.color }} /> Ступень коллекции
        </span>
        <b>{r.name}</b>
      </p>
    </aside>
  );
}

function HeroPeek({ s, who }: { s: Duel["me"]; who: "me" | "foe" }) {
  const def = cardDef(s.heroCard);
  const pth = PATHS.find((p) => p.id === s.pathId);
  return (
    <aside className="du-peek">
      <p className="du-peek-k">{who === "me" ? "Ваш герой" : "Герой соперника"} · {s.path}</p>
      <h3>{def?.name ?? s.name}</h3>
      <p className="du-peek-s">{def?.series}</p>
      <div className="du-peek-st">
        <span>
          <b className="h">{s.hp}</b> Здоровье
        </span>
        <span>
          <b className="c">{s.ult}</b> из {ULT_MAX} ульта
        </span>
      </div>
      <div className="du-peek-box">
        <b>Ульта · {ultName(s.heroCard, s.heroCls)}</b>
        <span>{ULT_EFFECT[s.heroCls]}. Шкала копится от атак, заклинаний и потерь.</span>
      </div>
      {pth ? (
        <div className="du-peek-box">
          <b>Путь · {pth.passive.name}</b>
          <span>{pth.passive.text}</span>
        </div>
      ) : null}
      {s.grave.length ? <p className="du-peek-line">Погибших персонажей: {s.grave.length}</p> : null}
    </aside>
  );
}

function BattleMenu({ set, onSet, onClose, onSurrender }: { set: Settings; onSet: (f: (s: Settings) => Settings) => void; onClose: () => void; onSurrender?: () => void }) {
  const up = <K extends keyof Settings>(k: K, v: Settings[K]) => onSet((x) => ({ ...x, [k]: v }));
  const slider = (k: "vol" | "sfx" | "music", label: string) => (
    <label className="du-menu-sl">
      <span>{label}</span>
      <input type="range" min={0} max={100} value={set[k]} onChange={(e) => up(k, Number(e.target.value))} disabled={!set.sound} style={{ "--v": `${set[k]}%` } as CSSProperties} />
      <b>{set[k]}</b>
    </label>
  );
  return (
    <div className="du-menu-wrap" onClick={onClose}>
      <div className="du-menu" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Меню">
        <div className="du-menu-h">
          <h3>{onSurrender ? "Меню" : "Настройки"}</h3>
          <button type="button" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>
        <button type="button" className="du-menu-btn" onClick={onClose}>
          {onSurrender ? "Продолжить бой" : "Готово"}
        </button>
        {onSurrender ? (
        <button type="button" className="du-menu-btn red" onClick={onSurrender}>
          <Svg name="flag" size={16} /> Сдаться
        </button>
        ) : null}
        <p className="du-menu-k">Качество графики</p>
        <div className="du-menu-seg">
          {(
            [
              ["ultra", "Ультра"],
              ["high", "Высокое"],
              ["low", "Низкое"],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" className={set.quality === v ? "on" : ""} onClick={() => up("quality", v)}>
              {l}
            </button>
          ))}
        </div>
        <div className="du-menu-row">
          <p className="du-menu-k">Звук</p>
          <button type="button" className={`du-tgl${set.sound ? " on" : ""}`} onClick={() => up("sound", !set.sound)} aria-label="Звук" />
        </div>
        {slider("vol", "Общая")}
        {slider("sfx", "Эффекты")}
        {slider("music", "Музыка")}
        <div className="du-menu-row">
          <span>Вспышки и тряска</span>
          <button type="button" className={`du-tgl${set.flash ? " on" : ""}`} onClick={() => up("flash", !set.flash)} aria-label="Вспышки и тряска" />
        </div>
        <p className="du-menu-k">Скорость анимаций</p>
        <div className="du-menu-seg">
          {([1, 1.5, 2] as const).map((v) => (
            <button key={v} type="button" className={set.speed === v ? "on" : ""} onClick={() => up("speed", v)}>
              ×{String(v).replace(".", ",")}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
