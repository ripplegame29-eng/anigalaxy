"use client";

import { useState, type CSSProperties } from "react";
import { cardDef } from "@/lib/cards/catalog";
import { GameCard } from "../../cards/GameCard";
import { Cur, Ico } from "../../cards/icons";
import { PATHS } from "../paths";
import { CHAPTERS, RAID, readPve, today, type Stage } from "../pve";
import type { DuelOpts } from "../engine";
import { SecShell, type SecId } from "./Shell";

export type PlayFn = (opts: DuelOpts, stage?: Stage) => void;
const pathOf = (id: string) => PATHS.find((p) => p.id === id);

/* ============================ Кампания ============================ */

export function CampaignPage({ onBack, onNav, onPlay }: { onBack: () => void; onNav: (id: SecId) => void; onPlay: PlayFn }) {
  const [save] = useState(readPve);
  const firstOpen = CHAPTERS.findIndex((c) => c.stages.some((s) => !save.done.includes(s.id)));
  const [ci, setCi] = useState(Math.max(0, firstOpen));
  const ch = CHAPTERS[ci];
  const unlocked = (i: number) => i === 0 || save.done.includes(ch.stages[i - 1].id);
  const chapterOpen = (i: number) => i === 0 || CHAPTERS[i - 1].stages.every((s) => save.done.includes(s.id));
  const nextIdx = ch.stages.findIndex((s, i) => unlocked(i) && !save.done.includes(s.id));
  const [si, setSi] = useState(nextIdx < 0 ? 0 : nextIdx);
  const st = ch.stages[si];
  const p = pathOf(st.path);
  const done = save.done.includes(st.id);
  // точки маршрута на карте главы (в процентах)
  const PTS = [
    [12, 72],
    [30, 40],
    [50, 66],
    [68, 34],
    [86, 58],
  ];
  return (
    <SecShell id="campaign" kicker="Путь через миры" title="Кампания" onBack={onBack} onNav={onNav} board="campaign">
      <div className="gx-cp" style={{ "--cc": ch.color } as CSSProperties}>
        <div className="cp-chapters">
          {CHAPTERS.map((c, i) => {
            const n = c.stages.filter((s) => save.done.includes(s.id)).length;
            const open = chapterOpen(i);
            return (
              <button
                key={c.id}
                type="button"
                className={`cp-ch${i === ci ? " on" : ""}${open ? "" : " lock"}`}
                disabled={!open}
                onClick={() => {
                  setCi(i);
                  setSi(0);
                }}
                style={{ "--cc": c.color } as CSSProperties}
              >
                { }
                <img src={`/api/cards/art/${c.art}?w=320`} alt="" />
                <span>
                  <b>{c.name}</b>
                  <small>{open ? `${n} из ${c.stages.length} этапов` : "Пройдите прошлую главу"}</small>
                </span>
                {!open ? <Ico name="lock" size={18} /> : null}
              </button>
            );
          })}
        </div>

        <div className="cp-map">
          <svg className="cp-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <path d={`M ${PTS.map(([x, y]) => `${x} ${y}`).join(" L ")}`} />
          </svg>
          {ch.stages.map((s, i) => {
            const ok = save.done.includes(s.id);
            const open = unlocked(i);
            return (
              <button
                key={s.id}
                type="button"
                className={`cp-node${ok ? " done" : ""}${open ? "" : " lock"}${i === si ? " on" : ""}${s.boss ? " boss" : ""}`}
                style={{ left: `${PTS[i][0]}%`, top: `${PTS[i][1]}%` }}
                disabled={!open}
                onClick={() => setSi(i)}
              >
                { }
                <img src={`/api/cards/art/${s.foe}?w=200`} alt="" />
                <em>{ok ? <Ico name="check" size={14} /> : open ? i + 1 : <Ico name="lock" size={12} />}</em>
                <b>{s.name}</b>
              </button>
            );
          })}
        </div>

        <aside className="cp-stage" key={st.id}>
          <p className="sx-k">
            {st.boss ? "Босс главы" : `Этап ${si + 1}`} · {ch.sub}
          </p>
          <h2>{st.name}</h2>
          <div className="cp-prog" title="Пройдено этапов главы">
            <i style={{ width: `${(ch.stages.filter((x) => save.done.includes(x.id)).length / ch.stages.length) * 100}%` }} />
            <span>
              {ch.stages.filter((x) => save.done.includes(x.id)).length} / {ch.stages.length}
            </span>
          </div>
          <div className="cp-foe">
            <GameCard cardId={st.foe} stats={false} live sizes="220px" />
          </div>
          <div className="cp-facts">
            <span>
              <Ico name="heart" size={15} />
              <b>{st.hp}</b> здоровья
            </span>
            <span style={{ "--pc": p?.color } as CSSProperties}>
              <i>{p?.icon}</i> {p?.name}
            </span>
          </div>
          <p className="cp-passive">
            <b>{p?.passive.name}.</b> {p?.passive.text}
          </p>
          <p className="cp-lore">{st.lore}</p>
          <div className="cp-reward">
            <small>{done ? "Награда получена" : "Награда за первую победу"}</small>
            <span>
              <Cur k="diamonds" size={16} /> {st.reward.diamonds}
            </span>
            <span>
              <Cur k="dust" size={16} /> {st.reward.dust}
            </span>
            {st.reward.packs ? (
              <span>
                <Cur k="packs" size={16} /> {st.reward.packs}
              </span>
            ) : null}
          </div>
          <button type="button" className="sx-btn big" onClick={() => onPlay({ mode: "campaign", foeHero: st.foe, foePath: st.path, foeHp: st.hp }, st)}>
            <Ico name="swords" size={18} /> {done ? "Сыграть снова" : "В бой"}
          </button>
          <small className="cp-foe-name">Противник: {cardDef(st.foe)?.name}</small>
        </aside>
      </div>
    </SecShell>
  );
}

/* ============================ Рейд-босс ============================ */

export function RaidPage({ onBack, onNav, onPlay }: { onBack: () => void; onNav: (id: SecId) => void; onPlay: PlayFn }) {
  const [save] = useState(readPve);
  const r = save.raid.day === today() ? save.raid : { ...save.raid, day: today(), tries: 0 };
  const left = RAID.attemptsPerDay - r.tries;
  const p = pathOf(RAID.path);
  const best = save.raid.best;
  const maxTier = RAID.tiers[RAID.tiers.length - 1].dmg;
  const top = [
    ["Sh0gun", 118, "monkey-d-luffy"],
    ["deadbrain", 96, "itachi-uchiha"],
    ["ruuudyk", 84, "makima"],
    ["Coolden", 71, "frieren"],
    ["Yanach", 63, "rem"],
    ["kitsune", 58, "zero-two"],
    ["McDuck", 41, "levi"],
  ] as const;
  const segs = 12;
  return (
    <SecShell id="raid" kicker="Босс недели · сбрасывается в понедельник" title="Рейд" onBack={onBack} onNav={onNav}>
      <div className="rbx">
        <section className="rbx-stage">
          { }
          <img className="rbx-bg" src={`/api/cards/art/${RAID.boss}?w=640`} alt="" />
          <div className="rbx-hero">
            <div className="rbx-pedestal">
              <i className="rbx-ring a" />
              <i className="rbx-ring b" />
              <i className="rbx-glow" />
              <div className="rbx-card">
                <GameCard cardId={RAID.boss} foil live sizes="360px" />
              </div>
            </div>
            <div className="rbx-info">
              <span className="rbx-badge">
                <Ico name="skull" size={14} /> Рейд-босс · SS
              </span>
              <small>{RAID.title}</small>
              <h2>{RAID.name}</h2>
              <p>{RAID.lore}</p>
              <div className="rbx-hp">
                <div className="rbx-hp-h">
                  <b>Здоровье босса</b>
                  <span>
                    {RAID.hp} / {RAID.hp}
                  </span>
                </div>
                <div className="rbx-hp-bar">
                  {Array.from({ length: segs }).map((_, i) => (
                    <i key={i} />
                  ))}
                </div>
              </div>
              <div className="rbx-stats">
                <span>
                  <Ico name="heart" size={16} />
                  <b>{RAID.hp}</b>
                  <small>здоровья</small>
                </span>
                <span>
                  <Ico name="clock" size={16} />
                  <b>{RAID.turns}</b>
                  <small>ходов на бой</small>
                </span>
                <span style={{ "--pc": p?.color } as CSSProperties}>
                  <i className="rbx-path">{p?.icon}</i>
                  <b>{p?.name}</b>
                  <small>{p?.passive.name}</small>
                </span>
                <span>
                  <Ico name="bolt" size={16} />
                  <b>
                    {left}/{RAID.attemptsPerDay}
                  </b>
                  <small>попыток сегодня</small>
                </span>
              </div>
            </div>
          </div>

          <div className="rbx-track">
            <div className="rbx-track-h">
              <b>Награды за урон в одном бою</b>
              <span>
                Ваш рекорд: <em>{best}</em>
              </span>
            </div>
            <div className="rbx-line">
              <i className="rbx-line-fill" style={{ width: `${Math.min(100, (best / maxTier) * 100)}%` }} />
              {RAID.tiers.map((t) => (
                <div key={t.dmg} className={`rbx-node${best >= t.dmg ? " got" : ""}`} style={{ left: `${(t.dmg / maxTier) * 100}%` }}>
                  <i>{best >= t.dmg ? <Ico name="check" size={14} /> : t.dmg}</i>
                  <span>{t.reward}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <aside className="rbx-side">
          <button type="button" className="rbx-go" disabled={left <= 0} onClick={() => onPlay({ mode: "raid", foeHero: RAID.boss, foePath: RAID.path, foeHp: RAID.hp, turnLimit: RAID.turns })}>
            <span>
              <b>{left > 0 ? "Атаковать" : "Попытки закончились"}</b>
              <small>{left > 0 ? `Осталось ${left} из ${RAID.attemptsPerDay} на сегодня` : "Новые попытки завтра"}</small>
            </span>
            <i>
              <Ico name="swords" size={24} />
            </i>
          </button>
          <div className="rbx-mine">
            <span>
              <small>Лучший урон</small>
              <b>{best}</b>
            </span>
            <span>
              <small>За неделю</small>
              <b>{save.raid.total}</b>
            </span>
          </div>
          <div className="rbx-board">
            <div className="rbx-board-h">
              <b>Лучшие охотники</b>
              <small>урон за бой</small>
            </div>
            <div className="rbx-podium">
              {[1, 0, 2].map((i) => (
                <div key={i} className={`rbx-pod p${i + 1}`}>
                  { }
                  <img src={`/api/cards/art/${top[i][2]}?w=120`} alt="" />
                  <b>{top[i][0]}</b>
                  <em>{top[i][1]}</em>
                  <i>{i + 1}</i>
                </div>
              ))}
            </div>
            {top.slice(3).map(([n, d, a], i) => (
              <div key={n} className="rbx-row">
                <b>{i + 4}</b>
                { }
                <img src={`/api/cards/art/${a}?w=80`} alt="" />
                <span>{n}</span>
                <em>{d}</em>
              </div>
            ))}
            <div className="rbx-row me">
              <b>—</b>
              <span>Вы</span>
              <em>{best || "нет урона"}</em>
            </div>
          </div>
        </aside>
      </div>
    </SecShell>
  );
}
