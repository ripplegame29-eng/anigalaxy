"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { cardDef } from "@/lib/cards/catalog";
import { LEVEL_BONUS, MAX_LEVEL, RANKS, SCROLL_DUST, sharpenChance } from "@/lib/cards/config";
import { act, useCards } from "@/lib/cards/client";
import { GameCard } from "../../cards/GameCard";
import { toast, useBusy } from "../../cards/common";
import { Cur, ScrollArt } from "../../cards/icons";
import { CardDrawer, SecShell, type SecId } from "./Shell";

interface Step {
  success: boolean;
  level: number;
  pity: number;
  chance: number;
}

export function SharpenPage({ onBack, onNav }: { onBack: () => void; onNav: (id: SecId) => void }) {
  const { state: s } = useCards();
  const [id, setId] = useState<number | null>(null);
  const [rank, setRank] = useState<number | null>(null);
  const [target, setTarget] = useState(5);
  const [budget, setBudget] = useState(10);
  const [useDust, setUseDust] = useState(true);
  const [log, setLog] = useState<Step[]>([]);
  const [fx, setFx] = useState<"" | "ok" | "fail">("");
  const [busy, run] = useBusy();
  const inv = useMemo(() => s?.inventory ?? [], [s]);
  const pool = useMemo(() => inv.filter((c) => !c.listed && c.level < MAX_LEVEL), [inv]);
  const card = inv.find((c) => c.id === id) ?? null;
  const def = card ? cardDef(card.cardId) : null;
  const chance = card ? (card.pity >= 100 ? 1 : sharpenChance(card.level)) : 0;

  const go = (auto: boolean) =>
    run(async () => {
      if (!card) return;
      const r = await act<{ steps: Step[]; level: number }>("sharpen", { id: card.id, useDust, target: auto ? Math.max(target, card.level + 1) : card.level + 1, maxSpend: auto ? budget : 1 });
      if (!r.ok) return toast(r.error, true);
      setLog((l) => [...r.result.steps.reverse(), ...l].slice(0, 12));
      const ok = r.result.steps.some((x) => x.success);
      setFx(ok ? "ok" : "fail");
      window.setTimeout(() => setFx(""), 900);
    });
  const buy = (n: number) =>
    run(async () => {
      if (!def) return;
      const r = await act("scrolls", { rank: def.rank, n });
      if (!r.ok) toast(r.error, true);
      else toast(`Куплено свитков: ${n}`);
    });

  return (
    <SecShell id="sharpen" kicker="Усиление героев" title="Заточка" onBack={onBack} onNav={onNav} board="sharpen">
      <div className="gx-sh">
        <section className="sh-stage">
          <div className="sh-scrolls">
            {s
              ? RANKS.map((r) => (
                  <span key={r.id} style={{ "--rc": r.color } as CSSProperties}>
                    <ScrollArt size={26} />
                    <b>{s.wallet.scrolls[r.id]}</b>
                    <small>{r.short}</small>
                  </span>
                ))
              : null}
          </div>
          {!card || !def ? (
            <div className="sh-empty">
              <ScrollArt size={64} />
              <b>Выберите карту справа</b>
              <p>Каждый уровень даёт +{Math.round(LEVEL_BONUS * 100)}% к характеристикам. При неудаче уровень не падает — копится гарантия.</p>
              <ol className="sh-steps">
                <li><i>1</i><b>Выберите карту</b><span>в ящике справа</span></li>
                <li><i>2</i><b>Проверьте шанс</b><span>и стоимость заточки</span></li>
                <li><i>3</i><b>Заточите</b><span>статы растут навсегда</span></li>
              </ol>
            </div>
          ) : (
            <div className="sh-work">
              <div className={`sh-card ${fx}`} style={{ "--rc": RANKS[def.rank].color } as CSSProperties}>
                <i className="sh-halo" />
                <GameCard cardId={card.cardId} foil={card.foil} level={card.level} evo={card.evo} sizes="300px" live />
                <div className="sh-pips">
                  {Array.from({ length: MAX_LEVEL }).map((_, i) => (
                    <i key={i} className={i < card.level ? "on" : ""} />
                  ))}
                </div>
              </div>
              <div className="sh-panel">
                <h2>{def.name}</h2>
                <p className="sh-lv">
                  Уровень <b>{card.level}</b> из {MAX_LEVEL} · +{Math.round(LEVEL_BONUS * (card.level - 1) * 100)}% к статам
                </p>
                <div className="sh-gauges">
                  <div className="sh-dial" style={{ "--p": chance * 100 } as CSSProperties}>
                    <span>
                      <b>{Math.round(chance * 100)}%</b>
                      <small>шанс</small>
                    </span>
                  </div>
                  <div className="sh-dial pity" style={{ "--p": card.pity } as CSSProperties}>
                    <span>
                      <b>{card.pity}%</b>
                      <small>гарантия</small>
                    </span>
                  </div>
                </div>
                <p className="sh-cost">
                  Свиток «{RANKS[def.rank].name}»: {s?.wallet.scrolls[def.rank] ?? 0} шт. · без свитка — <Cur k="dust" size={14} /> {SCROLL_DUST[def.rank]}
                </p>
                <div className="sh-btns">
                  <button type="button" className="sx-btn big" disabled={busy || card.level >= MAX_LEVEL} onClick={() => void go(false)}>
                    Заточить
                  </button>
                  <button type="button" className="sx-btn ghost" disabled={busy} onClick={() => void buy(5)}>
                    +5 свитков · <Cur k="dust" size={14} /> {SCROLL_DUST[def.rank] * 5}
                  </button>
                </div>
                <div className="sh-auto">
                  <p className="sx-k">Автозаточка</p>
                  <div className="sh-auto-row">
                    <label>
                      <small>До уровня</small>
                      <input type="range" min={card.level + 1} max={MAX_LEVEL} value={Math.max(target, card.level + 1)} onChange={(e) => setTarget(Number(e.target.value))} />
                      <b>{Math.max(target, card.level + 1)}</b>
                    </label>
                    <label>
                      <small>Попыток не больше</small>
                      <input type="range" min={1} max={100} value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
                      <b>{budget}</b>
                    </label>
                  </div>
                  <label className="sh-chk">
                    <input type="checkbox" checked={useDust} onChange={(e) => setUseDust(e.target.checked)} /> Докупать свитки за пыль
                  </label>
                  <button type="button" className="sx-btn" disabled={busy || card.level >= MAX_LEVEL} onClick={() => void go(true)}>
                    Запустить
                  </button>
                </div>
                {log.length ? (
                  <ul className="sh-log">
                    {log.map((x, i) => (
                      <li key={i} className={x.success ? "ok" : "no"}>
                        <b>{x.success ? "Успех" : "Неудача"}</b>
                        <span>
                          шанс {Math.round(x.chance * 100)}% · ур. {x.level}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          )}
        </section>
        <CardDrawer cards={pool} selected={id ? [id] : []} onPick={(c) => setId(c.id === id ? null : c.id)} rank={rank} onRank={setRank} title="Карты для заточки" />
      </div>
    </SecShell>
  );
}
