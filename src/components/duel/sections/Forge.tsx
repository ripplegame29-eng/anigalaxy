"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { cardDef } from "@/lib/cards/catalog";
import { MAX_LEVEL, MELT, RANKS, SPLIT, UPGRADE } from "@/lib/cards/config";
import { EVO, evoCost } from "@/lib/cards/season";
import { act, useCards, type InvCard } from "@/lib/cards/client";
import { GameCard } from "../../cards/GameCard";
import { toast, useBusy } from "../../cards/common";
import { Ico } from "../../cards/icons";
import { RevealCards, SecShell, freeCard, rankOf, type SecId } from "./Shell";

type Mode = "melt" | "split" | "upgrade" | "evolve";
type Shown = { cardId: string; foil?: boolean; level?: number; evo?: number }[];

const MODES: { id: Mode; name: string; sub: string; ico: "fire" | "swords" | "star" | "crown"; color: string }[] = [
  { id: "melt", name: "Переплавка", sub: `${MELT.need} карты → 1 новая`, ico: "fire", color: "#ff8a3d" },
  { id: "split", name: "Раскол", sub: "1 карта → 2 рангом ниже", ico: "swords", color: "#7cc8ff" },
  { id: "upgrade", name: "Улучшение", sub: `${UPGRADE.need} копии → анимированная`, ico: "star", color: "#ffd36b" },
  { id: "evolve", name: "Пробуждение", sub: "Новая форма героя", ico: "crown", color: "#b46bff" },
];

const RECIPE: Record<Mode, string> = {
  melt: `Три лишние карты одной ступени сплавляются в одну случайную — иногда рангом выше.`,
  split: "Разбейте ненужную карту на две случайные рангом ниже.",
  upgrade: "Три одинаковые копии превращаются в анимированную карту с голографической рамкой.",
  evolve: "Прокачанный герой и его копии — новая форма с живой аурой.",
};
const RECIPE_HINT: Record<Mode, string> = {
  melt: "Каждые три карты — одна случайная той же ступени или выше.",
  split: "Одна карта → две рангом ниже.",
  upgrade: "Нужны три копии одного героя.",
  evolve: "Сначала герой, затем его копии.",
};

export function ForgePage({ onBack, onNav }: { onBack: () => void; onNav: (id: SecId) => void }) {
  const { state: s } = useCards();
  const [mode, setMode] = useState<Mode>("melt");
  const [rank, setRank] = useState<number | null>(0);
  const [sel, setSel] = useState<number[]>([]);
  const [fx, setFx] = useState<string[] | null>(null);
  const [show, setShow] = useState<{ title: string; cards: Shown } | null>(null);
  useEffect(() => {
    if (!fx) return;
    const t = window.setTimeout(() => setFx(null), show ? 450 : 6000);
    return () => window.clearTimeout(t);
  }, [fx, show]);
  const [, setSpark] = useState(0);
  const [q, setQ] = useState("");
  const [busy, run] = useBusy();
  const inv = useMemo(() => s?.inventory ?? [], [s]);
  const m = MODES.find((x) => x.id === mode)!;

  const pick = (next: Mode) => {
    setMode(next);
    setSel([]);
    setRank(next === "melt" ? 0 : next === "split" ? 1 : null);
  };

  /* какие карты можно класть в горн в этом режиме */
  const pool = useMemo(() => {
    if (mode === "melt") return inv.filter((c) => freeCard(c) && rankOf(c) < 4);
    if (mode === "split") return inv.filter((c) => freeCard(c) && rankOf(c) >= 1);
    if (mode === "upgrade") {
      const cnt = new Map<string, number>();
      inv.filter((c) => freeCard(c) && !c.foil).forEach((c) => cnt.set(c.cardId, (cnt.get(c.cardId) ?? 0) + 1));
      return inv.filter((c) => freeCard(c) && !c.foil && (cnt.get(c.cardId) ?? 0) >= UPGRADE.need);
    }
    return inv.filter((c) => !c.listed && c.evo < EVO.maxTier);
  }, [inv, mode]);

  const chosen = sel.map((id) => inv.find((c) => c.id === id)).filter((c): c is InvCard => !!c);
  const first = chosen[0];

  const onPick = (c: InvCard) => {
    if (sel.includes(c.id)) return setSel(sel.filter((x) => x !== c.id));
    if (mode === "melt") {
      if (first && rankOf(first) !== rankOf(c)) return setSel([c.id]);
      if (sel.length < MELT.need) setSel([...sel, c.id]);
    } else if (mode === "split") setSel([c.id]);
    else if (mode === "upgrade") {
      const same = pool.filter((x) => x.cardId === c.cardId).sort((a, b) => b.level - a.level).slice(0, UPGRADE.need);
      setSel(same.map((x) => x.id));
    } else setSel([c.id]);
  };

  /* пробуждение */
  const hero = mode === "evolve" ? first : undefined;
  const copies = hero ? inv.filter((c) => c.id !== hero.id && c.cardId === hero.cardId && freeCard(c)) : [];
  const evoNeed = hero ? EVO.copies[hero.evo] : 0;
  const evoPrice = hero ? evoCost(rankOf(hero), hero.evo) : 0;

  const reason = !s
    ? ""
    : mode === "melt"
      ? sel.length < MELT.need
        ? `Положите ещё ${MELT.need - sel.length}`
        : ""
      : mode === "split"
        ? !first
          ? "Выберите карту"
          : s.split.used >= s.split.max
            ? "Лимит расколов на сегодня"
            : ""
        : mode === "upgrade"
          ? sel.length < UPGRADE.need
            ? "Нужны 3 одинаковые карты"
            : ""
          : !hero
            ? "Выберите героя"
            : hero.level < MAX_LEVEL
              ? `Нужен ${MAX_LEVEL} уровень`
              : copies.length < evoNeed
                ? `Копий ${copies.length} из ${evoNeed}`
                : s.wallet.dust < evoPrice
                  ? `Не хватает ${evoPrice - s.wallet.dust} пыли`
                  : "";

  const forge = () =>
    run(async () => {
      if (reason) return;
      setSpark((x) => x + 1);
      setFx(chosen.slice(0, 5).map((c) => c.cardId));
      await new Promise((res) => window.setTimeout(res, 1500));
      if (mode === "melt") {
        const r = await act<{ cardId: string }>("melt", { ids: sel });
        if (!r.ok) return toast(r.error, true);
        setShow({ title: "Из горна вышла новая карта", cards: [{ cardId: r.result.cardId }] });
      } else if (mode === "split") {
        const r = await act<{ cards: { cardId: string }[]; paid: number }>("split", { id: sel[0] });
        if (!r.ok) return toast(r.error, true);
        setShow({ title: "Раскол: две новые карты", cards: r.result.cards });
        if (r.result.paid) toast(`Списано ${r.result.paid} алмазов`);
      } else if (mode === "upgrade") {
        const r = await act<{ cardId: string; level: number }>("upgrade", { ids: sel });
        if (!r.ok) return toast(r.error, true);
        setShow({ title: "Анимированная карта!", cards: [{ cardId: r.result.cardId, foil: true, level: r.result.level }] });
      } else if (hero) {
        const fodder = copies.sort((a, b) => a.level - b.level).slice(0, evoNeed).map((c) => c.id);
        const r = await act<{ evo: number; cardId: string }>("evolve", { id: hero.id, ids: fodder });
        if (!r.ok) return toast(r.error, true);
        setShow({ title: EVO.names[r.result.evo], cards: [{ cardId: r.result.cardId, foil: hero.foil, level: hero.level, evo: r.result.evo }] });
      }
      setSel([]);
    });

  const slots = mode === "melt" ? MELT.need : mode === "upgrade" ? UPGRADE.need : mode === "evolve" ? 1 + Math.min(3, evoNeed || 2) : 1;
  const resultRank = first ? (mode === "melt" ? Math.min(4, rankOf(first) + 1) : mode === "split" ? Math.max(0, rankOf(first) - 1) : rankOf(first)) : null;

  const filled = mode === "evolve" ? (hero ? 1 : 0) + Math.min(copies.length, slots - 1) : Math.min(chosen.length, slots);
  const full = filled >= slots && !reason;

  const ranksFor = mode === "melt" ? [0, 1, 2, 3] : mode === "split" ? [1, 2, 3, 4] : [0, 1, 2, 3, 4];
  const list = pool.filter((c) => {
    if (rank !== null && rankOf(c) !== rank) return false;
    if (!q.trim()) return true;
    const d = cardDef(c.cardId);
    const t = q.trim().toLowerCase();
    return !!d && (d.name.toLowerCase().includes(t) || (d.series ?? "").toLowerCase().includes(t));
  });

  const actionLabel = mode === "melt" ? "Переплавить" : mode === "split" ? (s && s.split.used >= s.split.free ? `Расколоть · ${SPLIT.extraDiamonds} алм.` : "Расколоть бесплатно") : mode === "upgrade" ? "Улучшить" : `Пробудить · ${evoPrice} пыли`;

  const heroCard = mode === "evolve" ? hero : first;
  const dust = s?.wallet.dust ?? 0;
  const resultName = resultRank !== null ? RANKS[resultRank].name : "—";
  const statRows: { ico: "check" | "star" | "gift" | "clock"; v: string; l: string }[] = [
    { ico: "star", v: resultName, l: mode === "melt" ? "ранг результата" : mode === "split" ? "ранг двух карт" : "ранг карты" },
    { ico: "check", v: `${filled}/${slots}`, l: "карт в горне" },
    { ico: "gift", v: String(dust), l: "пыли в запасе" },
    { ico: "clock", v: mode === "split" && s ? `${Math.max(0, s.split.free - s.split.used)}` : mode === "evolve" ? `${evoPrice}` : "∞", l: mode === "split" ? "бесплатных расколов" : mode === "evolve" ? "пыли за пробуждение" : "попыток в день" },
  ];

  return (
    <SecShell id="forge" kicker="Мастерская" title="Кузница" onBack={onBack} onNav={onNav} board="forge">
      <div className="rbx fgz" style={{ "--fz": m.color } as CSSProperties}>
        <section className="rbx-stage">
          {heroCard ? (
             
            <img className="rbx-bg" src={`/api/cards/art/${heroCard.cardId}?w=640`} alt="" />
          ) : null}
          <div className="rbx-hero">
            <div className="rbx-pedestal">
              <i className="rbx-ring a" />
              <i className="rbx-ring b" />
              <i className="rbx-glow" />
              <div className={`rbx-card${full ? " fgz-ready" : ""}`}>
                {heroCard ? (
                  <GameCard cardId={heroCard.cardId} foil={heroCard.foil} level={heroCard.level} evo={heroCard.evo} live sizes="360px" />
                ) : (
                  <div className="fgz-empty">
                    <Ico name={m.ico} size={44} />
                    <b>Горн пуст</b>
                    <small>Выберите карты справа</small>
                  </div>
                )}
              </div>
            </div>
            <div className="rbx-info">
              <span className="rbx-badge">
                <Ico name={m.ico} size={14} /> Кузница · {m.sub}
              </span>
              <small>{reason && !full ? reason : "Всё готово — можно ковать"}</small>
              <h2>{m.name}</h2>
              <p>{RECIPE[mode]}</p>
              <div className="rbx-hp">
                <div className="rbx-hp-h">
                  <b>Заполнение горна</b>
                  <span>
                    {filled} / {slots}
                  </span>
                </div>
                <div className="rbx-hp-bar" style={{ gridTemplateColumns: `repeat(${slots},1fr)` }}>
                  {Array.from({ length: slots }).map((_, i) => (
                    <i key={i} className={i < filled ? "on" : ""} />
                  ))}
                </div>
              </div>
              <div className="rbx-stats">
                {statRows.map((x) => (
                  <span key={x.l}>
                    <Ico name={x.ico} size={16} />
                    <b>{x.v}</b>
                    <small>{x.l}</small>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="rbx-track fgz-modes">
            <div className="rbx-track-h">
              <b>Режим ковки</b>
              <span>
                {RECIPE_HINT[mode]}
              </span>
            </div>
            <nav>
              {MODES.map((x) => (
                <button key={x.id} type="button" className={x.id === mode ? "on" : ""} onClick={() => pick(x.id)} style={{ "--mc": x.color } as CSSProperties}>
                  <i>
                    <Ico name={x.ico} size={20} />
                  </i>
                  <span>
                    <b>{x.name}</b>
                    <small>{x.sub}</small>
                  </span>
                  {x.id === "split" && s ? <em>{Math.max(0, s.split.free - s.split.used)} беспл.</em> : null}
                </button>
              ))}
            </nav>
          </div>
        </section>

        <aside className="rbx-side">
          <button type="button" className="rbx-go" disabled={busy || !!reason} onClick={() => void forge()}>
            <span>
              <b>{reason ? "Ковать" : actionLabel}</b>
              <small>{reason || (resultRank !== null ? `Выйдет: случайная · ${RANKS[resultRank].name}` : RECIPE_HINT[mode])}</small>
            </span>
            <i>
              <Ico name={m.ico} size={24} />
            </i>
          </button>
          <div className="fgz-tray">
            {Array.from({ length: slots }).map((_, i) => {
              const c = mode === "evolve" ? (i === 0 ? hero : copies[i - 1]) : chosen[i];
              return (
                <span key={i} className={`fgz-slot${c ? " full" : ""}`}>
                  {c ? <GameCard cardId={c.cardId} foil={c.foil} level={c.level} evo={c.evo} stats={false} sizes="60px" /> : <Ico name="plus" size={14} />}
                </span>
              );
            })}
            <Ico name="right" size={16} />
            <span className="fgz-slot res" style={{ "--rc": resultRank !== null ? RANKS[resultRank].color : "rgba(255,255,255,.25)" } as CSSProperties}>
              ?
            </span>
            {sel.length ? (
              <button type="button" className="fgz-clear" onClick={() => setSel([])} aria-label="Очистить">
                <Ico name="close" size={14} />
              </button>
            ) : null}
          </div>
          <div className="rbx-board fgz-board">
            <div className="rbx-board-h">
              <b>Ваши карты</b>
              <small>{pool.length} подходят</small>
            </div>
            <div className="fgz-filters">
              {ranksFor.map((r) => {
                const n = pool.filter((c) => rankOf(c) === r).length;
                return (
                  <button key={r} type="button" className={rank === r ? "on" : ""} onClick={() => setRank(rank === r ? null : r)} style={{ "--rc": RANKS[r].color } as CSSProperties}>
                    <i />
                    {n}
                  </button>
                );
              })}
              {mode === "melt" ? (
                <button
                  type="button"
                  className="fgz-auto"
                  onClick={() => {
                    const r = rank ?? 0;
                    setSel(pool.filter((c) => rankOf(c) === r).sort((x, y) => x.level - y.level).slice(0, MELT.need).map((c) => c.id));
                  }}
                >
                  Авто
                </button>
              ) : null}
            </div>
            <label className="fgz-search">
              <Ico name="search" size={15} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя героя или тайтл" />
            </label>
            <div className="fgz-list">
              {list.length ? (
                list.map((c) => {
                  const d = cardDef(c.cardId);
                  const on = sel.includes(c.id) || (mode === "evolve" && copies.some((x) => x.id === c.id) && !!hero);
                  return (
                    <button key={c.id} type="button" className={`rbx-row fgz-row${on ? " on" : ""}`} onClick={() => onPick(c)} style={{ "--rc": RANKS[d?.rank ?? 0].color } as CSSProperties}>
                      { }
                      <img src={`/api/cards/art/${c.cardId}?w=80`} alt="" />
                      <span>
                        <b>{d?.name}</b>
                        <small>
                          <i />
                          {RANKS[d?.rank ?? 0].name}
                          {c.level > 1 ? ` · ур. ${c.level}` : ""}
                        </small>
                      </span>
                      <em>{on ? <Ico name="check" size={14} /> : null}</em>
                    </button>
                  );
                })
              ) : (
                <div className="fgz-none">
                  <b>{mode === "upgrade" ? "Нужны три одинаковые карты" : "Подходящих карт нет"}</b>
                  <p>{mode === "upgrade" ? "Соберите три копии одного героя в паках." : "Откройте паки или смените фильтр."}</p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
      {fx ? (
        <div className="fgy-fx" aria-hidden>
          <i className="fgy-fx-core" />
          <i className="fgy-fx-ring" />
          <i className="fgy-fx-flash" />
          {fx.map((id, i) => (
            <span key={`${id}${i}`} className="fgy-fx-card" style={{ "--i": i, "--n": fx.length } as CSSProperties}>
              { }
              <img src={`/api/cards/art/${id}?w=360`} alt="" />
            </span>
          ))}
          {Array.from({ length: 18 }, (_, i) => (
            <b key={i} className="fgy-fx-p" style={{ "--a": `${i * 20}deg`, "--d": `${i % 3}` } as CSSProperties} />
          ))}
        </div>
      ) : null}
      {show ? <RevealCards title={show.title} cards={show.cards} onClose={() => setShow(null)} /> : null}
    </SecShell>
  );
}
