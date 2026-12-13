"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { CATALOG } from "@/lib/cards/catalog";
import { ACHIEVEMENTS, STREAK, rewardText, type Reward } from "@/lib/cards/progress";
import { act, useCards } from "@/lib/cards/client";
import { fmtLeft, toast, useBusy, useNow } from "../../cards/common";
import { Cur, Ico, type IcoName } from "../../cards/icons";
import { SecShell, type SecId } from "./Shell";

type View = "quests" | "medals" | "sets" | "streak";

function Chips({ r }: { r: Reward }) {
  return (
    <span className="pg2-chips">
      {r.diamonds ? (
        <i>
          <Cur k="diamonds" size={13} /> {r.diamonds}
        </i>
      ) : null}
      {r.dust ? (
        <i>
          <Cur k="dust" size={13} /> {r.dust}
        </i>
      ) : null}
      {r.packs ? (
        <i>
          <Cur k="packs" size={13} /> {r.packs}
        </i>
      ) : null}
      {r.scroll ? <i>Свиток ×{r.scroll}</i> : null}
    </span>
  );
}

export function ProgressPage({ onBack, onNav }: { onBack: () => void; onNav: (id: SecId) => void }) {
  const { state: s } = useCards();
  const now = useNow(30_000);
  const [view, setView] = useState<View>("quests");
  const [busy, run] = useBusy();
  const claim = (op: string, body: Record<string, unknown>, ok: string) =>
    run(async () => {
      const r = await act(op, body);
      toast(r.ok ? ok : r.error, !r.ok);
    });
  const p = s?.progress;
  const tiersAll = ACHIEVEMENTS.reduce((a, d) => a + d.tiers.length, 0);
  const tiersGot = p ? p.achievements.reduce((a, v) => a + v.claimed, 0) : 0;
  const pct = tiersAll ? Math.round((tiersGot / tiersAll) * 100) : 0;
  const posterOf = useMemo(() => {
    const m = new Map<string, string>();
    CATALOG.forEach((c) => {
      if (!m.has(c.series) || c.rank > (CATALOG.find((x) => x.id === m.get(c.series))?.rank ?? 0)) m.set(c.series, c.id);
    });
    return m;
  }, []);
  if (!p) return <SecShell id="progress" kicker="Путь коллекционера" title="Прогресс" onBack={onBack} onNav={onNav}>{null}</SecShell>;

  const ready = {
    quests: p.weekly.filter((m) => !m.claimed && m.progress >= m.goal).length,
    medals: p.achievements.filter((a) => a.done > a.claimed).length,
    sets: p.sets.filter((x) => x.need.some((n, i) => x.owned >= n && !x.claimed[i])).length,
    streak: 0,
  };
  const VIEWS: [View, string, IcoName][] = [
    ["quests", "Задания недели", "target"],
    ["medals", "Медали", "trophy"],
    ["sets", "Наборы по аниме", "book"],
    ["streak", "Серия входов", "fire"],
  ];

  return (
    <SecShell id="progress" kicker="Путь коллекционера" title="Прогресс" onBack={onBack} onNav={onNav}>
      <div className="pg2">
        <aside className="pg2-side">
          <div className="pg2-orb" style={{ "--p": pct } as CSSProperties}>
            <span>
              <b>{pct}%</b>
              <small>медалей</small>
            </span>
          </div>
          <div className="pg2-kpi">
            <span>
              <b>{p.stats.distinct ?? 0}</b>
              <small>героев</small>
            </span>
            <span>
              <b>{p.stats.packs ?? 0}</b>
              <small>{(() => { const n = p.stats.packs ?? 0; return n % 10 === 1 && n % 100 !== 11 ? "пак" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "пака" : "паков"; })()}</small>
            </span>
            <span>
              <b>{p.stats.wins ?? 0}</b>
              <small>побед</small>
            </span>
            <span>
              <b>{p.streak.n}</b>
              <small>дней подряд</small>
            </span>
          </div>
          <nav className="pg2-nav">
            {VIEWS.map(([v, l, ico]) => (
              <button key={v} type="button" className={view === v ? "on" : ""} onClick={() => setView(v)}>
                <Ico name={ico} size={18} />
                {l}
                {ready[v] ? <em>{ready[v]}</em> : null}
              </button>
            ))}
          </nav>
        </aside>

        <section className="pg2-main">
          {view === "quests" ? (
            <>
              <div className="pg2-h">
                <h2>Задания недели</h2>
                <span>
                  <Ico name="clock" size={14} /> Новые через {fmtLeft(p.weekEndsAt - now)}
                </span>
              </div>
              <div className="pg2-quests">
                {p.weekly.map((m, i) => {
                  const ok = !m.claimed && m.progress >= m.goal;
                  const q = Math.min(100, (m.progress / m.goal) * 100);
                  return (
                    <article key={m.id} className={`pg2-quest${m.claimed ? " done" : ok ? " ready" : ""}`} style={{ animationDelay: `${i * 0.06}s` }}>
                      <div className="pg2-ring" style={{ "--p": q } as CSSProperties}>
                        <b>
                          {Math.min(m.progress, m.goal)}/{m.goal}
                        </b>
                      </div>
                      <div className="pg2-quest-b">
                        <b>{m.text}</b>
                        <Chips r={m.reward} />
                      </div>
                      <button type="button" className="sx-btn" disabled={busy || !ok} onClick={() => void claim("weekly-claim", { id: m.id }, "Награда получена")}>
                        {m.claimed ? "Получено" : ok ? "Забрать" : `${Math.round(q)}%`}
                      </button>
                    </article>
                  );
                })}
              </div>
            </>
          ) : view === "medals" ? (
            <>
              <div className="pg2-h">
                <h2>Медали</h2>
                <span>
                  {tiersGot} из {tiersAll} ступеней
                </span>
              </div>
              <div className="pg2-medals">
                {ACHIEVEMENTS.map((d) => {
                  const a = p.achievements.find((x) => x.id === d.id);
                  const claimed = a?.claimed ?? 0;
                  const next = d.tiers[Math.min(claimed, d.tiers.length - 1)];
                  const canClaim = !!a && a.done > a.claimed;
                  const full = claimed >= d.tiers.length;
                  return (
                    <article key={d.id} className={`pg2-medal t${Math.min(4, claimed)}${canClaim ? " ready" : ""}${full ? " full" : ""}`}>
                      <div className="pg2-medal-ico">
                        <Ico name={d.icon as IcoName} size={30} />
                      </div>
                      <b>{d.name}</b>
                      <small>{d.desc}</small>
                      <div className="pg2-pips">
                        {d.tiers.map((t, i) => (
                          <i key={i} className={i < claimed ? "on" : i < (a?.done ?? 0) ? "ready" : ""} />
                        ))}
                      </div>
                      <p>
                        {full ? "Все ступени" : `${Math.min(a?.value ?? 0, next.goal)} / ${next.goal}`}
                      </p>
                      {full ? null : <Chips r={next.reward} />}
                      <button type="button" className="sx-btn" disabled={busy || !canClaim} onClick={() => void claim("ach-claim", { id: d.id }, `«${d.name}»: ${rewardText(next.reward)}`)}>
                        {canClaim ? "Забрать" : full ? "Собрано" : "В процессе"}
                      </button>
                    </article>
                  );
                })}
              </div>
            </>
          ) : view === "sets" ? (
            <>
              <div className="pg2-h">
                <h2>Наборы по аниме</h2>
                <span>Соберите половину и весь набор героев одного аниме</span>
              </div>
              <div className="pg2-sets">
                {p.sets
                  .slice()
                  .sort((a, b) => b.owned / b.size - a.owned / a.size)
                  .map((st) => (
                    <article key={st.series} className="pg2-set">
                      { }
                      <img src={`/api/cards/art/${posterOf.get(st.series) ?? ""}?w=320`} alt="" />
                      <div className="pg2-set-b">
                        <b>{st.series}</b>
                        <div className="pg2-bar">
                          <i style={{ width: `${(st.owned / st.size) * 100}%` }} />
                          {st.need.map((n) => (
                            <em key={n} style={{ left: `${(n / st.size) * 100}%` }} />
                          ))}
                        </div>
                        <small>
                          {st.owned} из {st.size}
                        </small>
                        <div className="pg2-set-btns">
                          {st.need.map((n, i) => (
                            <button key={n} type="button" className={`sx-mini${st.claimed[i] ? " got" : ""}`} disabled={busy || st.claimed[i] || st.owned < n} onClick={() => void claim("set-claim", { series: st.series, tier: i }, "Награда за набор получена")}>
                              {st.claimed[i] ? "Получено" : i === 0 ? `Половина · ${n}` : `Весь · ${n}`}
                            </button>
                          ))}
                        </div>
                      </div>
                    </article>
                  ))}
              </div>
            </>
          ) : (
            <>
              <div className="pg2-h">
                <h2>Серия входов</h2>
                <span>Заходите каждый день — серия растёт, а вместе с ней бонус к подарку дня</span>
              </div>
              {(() => {
                const st = p.streak;
                const nextM = st.milestones.find((m) => !m.claimed && m.day > st.n) ?? st.milestones[st.milestones.length - 1];
                const left = Math.max(0, nextM.day - st.n);
                const plural = (n: number, a: string, b: string, c: string) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
                const DAYS: [number, number][] = [[50, 210], [226, 392], [415, 590], [615, 785], [805, 980], [1002, 1177], [1200, 1412]];
                const MILES: [number, number][] = [[45, 355], [377, 716], [738, 1089], [1111, 1415]];
                const HOW: [number, number][] = [[47, 487], [511, 951], [975, 1417]];
                const W = 1461;
                const box = (x0: number, x1: number, y0: number, y1: number): CSSProperties => ({ left: `${(x0 / W) * 100}%`, width: `${((x1 - x0) / W) * 100}%`, top: `${(y0 / 1076) * 100}%`, height: `${((y1 - y0) / 1076) * 100}%` });
                const cycle = st.claimedToday ? ((st.n - 1) % 7) + 1 : st.n % 7;
                return (
                  <div className="stkb">
                    <i className="stkb-snow s1" aria-hidden />
                    <i className="stkb-snow s2" aria-hidden />
                    <i className="stkb-ring" aria-hidden />
                    {[[44, 19, 0], [90, 25, 1.2], [58, 5, 2.1], [97, 49, 0.6], [3, 54, 1.7]].map(([x, y, d], i) => (
                      <i key={i} className="stkb-spark" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s` }} aria-hidden />
                    ))}
                    <div className="stkb-hero" style={box(232, 765, 158, 338)}>
                      <small>Текущая серия</small>
                      <b>
                        {st.n} <em>{plural(st.n, "день", "дня", "дней")}</em>
                      </b>
                      <div className="stkb-bar">
                        <i style={{ width: `${Math.min(100, (st.n / nextM.day) * 100)}%` }} />
                      </div>
                      <span className="stkb-cap">{left ? `До награды «${nextM.day} ${plural(nextM.day, "день", "дня", "дней")}» — ещё ${left}` : "Все награды серии открыты"}</span>
                      <div className="stkb-kpis">
                        <span>
                          <b>+{st.bonusPct}%</b> к подарку дня
                        </span>
                        <span>
                          Рекорд <b>{st.best}</b>
                        </span>
                        <span>
                          Подарок: <b>{st.claimedToday ? "получен" : "ждёт"}</b>
                        </span>
                      </div>
                    </div>
                    {DAYS.map(([x0, x1], i) => {
                      const day = i + 1;
                      const done = st.n > 0 && day <= cycle;
                      const today = st.claimedToday ? day === cycle : day === cycle + 1;
                      return (
                        <div key={day} className={`stkb-day${done ? " done" : ""}${today ? " today" : ""}${day === 7 ? " big" : ""}`} style={{ ...box(x0, x1, 408, 570), "--i": i } as CSSProperties}>
                          {day === 7 ? null : <span className="stkb-day-n">День {day}</span>}
                          {day === 7 ? null : (
                            <i>
                              <Ico name={done ? "check" : "gift"} size={22} />
                            </i>
                          )}
                          <b>{today ? "Сегодня" : done ? "Получено" : day === 7 ? "Главный приз" : "Подарок дня"}</b>
                        </div>
                      );
                    })}
                    {st.milestones.slice(0, 4).map((m, i) => (
                      <div key={m.day} className={`stkb-mile${m.claimed ? " got" : st.n >= m.day ? " ready" : ""}`} style={{ ...box(MILES[i][0], MILES[i][1], 632, 792), "--i": i } as CSSProperties}>
                        <span className="stkb-tag">{m.claimed ? "Получено" : st.n >= m.day ? "Открыто" : "Закрыто"}</span>
                        <b>{m.day}</b>
                        <small>{plural(m.day, "день", "дня", "дней")} подряд</small>
                        <div className="stkb-pb">
                          <i style={{ width: `${Math.min(100, (st.n / m.day) * 100)}%` }} />
                        </div>
                        <Chips r={m.reward} />
                      </div>
                    ))}
                    {[
                      ["Заходите каждый день", "Один вход в сутки продлевает серию. Пропуск дня сбрасывает её."],
                      ["Забирайте подарок дня", `Чем длиннее серия, тем выше бонус к подарку — до +${Math.round(STREAK.maxBonus * 100)}% (+${Math.round(STREAK.bonusPerDay * 100)}% за каждый день).`],
                      ["Открывайте награды", `На ${STREAK.milestones.map((m) => m.day).join(", ")} день ждут алмазы, пыль, паки и свитки.`],
                    ].map(([t, d], i) => (
                      <div key={t} className="stkb-how" style={box(HOW[i][0], HOW[i][1], 831, 999)}>
                        <b>{t}</b>
                        <small>{d}</small>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </>
          )}
        </section>
      </div>
    </SecShell>
  );
}
