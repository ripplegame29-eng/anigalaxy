"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { cardDef } from "@/lib/cards/catalog";
import { RANKS } from "@/lib/cards/config";
import { PASS, passReward, type PassTrack } from "@/lib/cards/season";
import { rewardText, type Reward } from "@/lib/cards/progress";
import { act, useCards } from "@/lib/cards/client";
import { fmtLeft, toast, useBusy, useNow } from "../../cards/common";
import { Cur, Ico } from "../../cards/icons";
import { SecShell, type SecId } from "./Shell";

const PAGE = 8;
const SLOT_X = [222, 436, 647, 858, 1069, 1279, 1490, 1700];

function RewardIco({ r, big }: { r: Reward; big?: boolean }) {
  const d = r.card ? cardDef(r.card) : null;
  if (d)
    return (
       
      <img className="ss-face" src={`/api/cards/art/${d.id}?w=200`} alt="" style={{ "--rc": RANKS[d.rank].color } as CSSProperties} />
    );
  const k = r.packs ? "packs" : r.diamonds ? "diamonds" : "dust";
  return <Cur k={k} size={big ? 46 : 38} />;
}

export function SeasonPage({ onBack, onNav }: { onBack: () => void; onNav: (id: SecId) => void }) {
  const { state: s } = useCards();
  const now = useNow(60_000);
  const [busy, run] = useBusy();
  const [page, setPage] = useState<number | null>(null);
  const p = s?.events.pass;
  if (!p) return <SecShell id="season" kicker="Сезон карточек" title="Сезон" onBack={onBack} onNav={onNav}>{null}</SecShell>;
  const levels = Array.from({ length: PASS.levels }, (_, i) => i + 1);
  const pct = p.level >= PASS.levels ? 100 : (p.into / PASS.xpPerLevel) * 100;
  const claim = (track: PassTrack, level: number) =>
    run(async () => {
      const r = await act<{ reward: Reward }>("pass-claim", { track, level });
      toast(r.ok ? `Награда: ${rewardText(r.result.reward)}` : r.error, !r.ok);
    });
  const claimAll = () =>
    run(async () => {
      let n = 0;
      for (const l of levels) {
        if (l > p.level) break;
        for (const track of ["free", "premium"] as PassTrack[]) {
          if (track === "premium" && !p.bought) continue;
          if ((track === "free" ? p.free : p.premium).includes(l)) continue;
          const r = await act<{ reward: Reward }>("pass-claim", { track, level: l });
          if (r.ok) n++;
        }
      }
      toast(n ? `Забрано наград: ${n}` : "Нечего забирать", !n);
    });
  const pages = Math.ceil(PASS.levels / PAGE);
  const cur = Math.min(pages - 1, Math.max(0, page ?? Math.floor((Math.max(1, p.level) - 1) / PAGE)));
  const go = (d: number) => setPage(Math.min(pages - 1, Math.max(0, cur + d)));
  const toMe = () => setPage(Math.floor((Math.max(1, p.level) - 1) / PAGE));
  const buy = () =>
    run(async () => {
      const r = await act("pass-buy", {});
      toast(r.ok ? "Премиум-лента открыта" : r.error, !r.ok);
    });
  const can = levels.filter((l) => l <= p.level && !p.free.includes(l)).length + (p.bought ? levels.filter((l) => l <= p.level && !p.premium.includes(l)).length : 0);

  const node = (l: number, track: PassTrack) => {
    const r = passReward(l, track);
    const got = (track === "free" ? p.free : p.premium).includes(l);
    const open = l <= p.level && (track === "free" || p.bought);
    const st = got ? "got" : open ? "can" : "lock";
    return (
      <button key={track} type="button" className={`ss-node ${track} ${st}${l % 5 === 0 ? " big" : ""}`} disabled={st !== "can" || busy} onClick={() => void claim(track, l)} title={rewardText(r)}>
        <RewardIco r={r} big={l % 5 === 0} />
        <small>{rewardText(r).split(",")[0]}</small>
        {st === "got" ? (
          <i className="ss-mark">
            <Ico name="check" size={12} />
          </i>
        ) : st === "lock" && track === "premium" && !p.bought ? (
          <i className="ss-mark lock">
            <Ico name="lock" size={11} />
          </i>
        ) : null}
      </button>
    );
  };

  return (
    <SecShell id="season" kicker={`Сезон карточек · ещё ${fmtLeft(p.endsAt - now)}`} title="Сезон" onBack={onBack} onNav={onNav}>
      <div className="gx-ss">
        <div className="ss-top">
          <div className="ss-lv" style={{ "--p": (p.level / PASS.levels) * 100 } as CSSProperties}>
            <span>
              <em>Уровень</em>
              <b>{p.level}</b>
              <small>из {PASS.levels}</small>
            </span>
          </div>
          <div className="ss-info">
            <h2>Звёздная лента</h2>
            <p>Очки сезона идут за победы, паки и задания. Каждые {PASS.xpPerLevel} очков — новый уровень и награда.</p>
            <div className="ss-xp">
              <i style={{ width: `${pct}%` }} />
            </div>
            <small>
              {p.into} / {PASS.xpPerLevel} очков до уровня {Math.min(PASS.levels, p.level + 1)}
            </small>
            <div className="ss-stats">
              <span>
                <b>{p.level * PASS.xpPerLevel + p.into}</b>
                <small>очков сезона</small>
              </span>
              <span>
                <b>
                  {p.free.length + p.premium.length}
                  <em> / {PASS.levels * 2}</em>
                </b>
                <small>наград получено</small>
              </span>
              <span>
                <b>{fmtLeft(p.endsAt - now)}</b>
                <small>до конца сезона</small>
              </span>
            </div>
          </div>
          <div className="ss-cta">
            {can ? (
              <button type="button" className="ss-ready" disabled={busy} onClick={() => void claimAll()}>
                Забрать всё · {can}
              </button>
            ) : null}
            {p.bought ? (
              <span className="ss-bought">
                <Ico name="crown" size={16} /> Премиум-лента открыта
              </span>
            ) : (
              <button type="button" className="sx-btn big" disabled={busy} onClick={() => void buy()}>
                <Ico name="crown" size={18} /> Премиум · <span className="ss-price">
                  <Cur k="diamonds" size={18} />
                  {p.price}
                </span>
              </button>
            )}
            <Link href="/battlepass" className="sx-btn ghost">
              Боевой пропуск сайта
            </Link>
          </div>
        </div>
        <div className="ss-bar">
          <b>Награды сезона</b>
          <span className="ss-legend">
            <i className="f" /> Бесплатная лента
            <i className="p" /> Премиум-лента
          </span>
          <div className="ss-nav">
            <button type="button" onClick={toMe}>К моему уровню</button>
            <button type="button" aria-label="Назад" disabled={cur === 0} onClick={() => go(-1)}>
              <Ico name="left" size={16} />
            </button>
            {Array.from({ length: pages }, (_, i) => (
              <button key={i} type="button" className={`ss-pg${i === cur ? " on" : ""}`} onClick={() => setPage(i)}>
                {i * PAGE + 1}–{Math.min(PASS.levels, (i + 1) * PAGE)}
              </button>
            ))}
            <button type="button" aria-label="Вперёд" disabled={cur === pages - 1} onClick={() => go(1)}>
              <Ico name="right" size={16} />
            </button>
          </div>
        </div>
        <div className="ss-boardwrap">
          <div className="ss-board">
            <i className="ss-aurora" aria-hidden />
            <i className="ss-snow s1" aria-hidden />
            <i className="ss-snow s2" aria-hidden />
            {[
              [5.4, 22.2, 0],
              [92, 19, 0.7],
              [94.5, 28, 1.4],
              [11.6, 81, 0.4],
              [90.6, 82, 1.1],
              [34, 28, 1.9],
            ].map(([x, y, d], i) => (
              <i key={i} className="ss-spark" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s` }} aria-hidden />
            ))}
            {[
              [79.5, 40.4],
              [72.5, 61],
              [77, 62.5],
              [56.8, 58],
              [30, 60],
            ].map(([x, y], i) => (
              <i key={i} className="ss-lamp" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.9}s` }} aria-hidden />
            ))}
            <span className="ss-lane-n free">Бесплатно</span>
            <span className="ss-lane-n prem">
              <Ico name="crown" size={12} /> Премиум
            </span>
            {Array.from({ length: PAGE }, (_, i) => {
              const l = cur * PAGE + i + 1;
              if (l > PASS.levels) return null;
              const left = (SLOT_X[i] / 2117) * 100;
              return (
                <div key={`${cur}-${l}`} data-l={l} className={`ss-col${l <= p.level ? " reached" : ""}${l === p.level ? " here" : ""}`} style={{ left: `${left}%`, "--i": i } as CSSProperties}>
                  {node(l, "free")}
                  <b className="ss-num">{l}</b>
                  {node(l, "premium")}
                </div>
              );
            })}
          </div>
        </div>
        <section className="ss-feat">
          <div className="ss-bar">
            <b>Главные награды</b>
            <span className="ss-legend">Каждый пятый уровень — особая награда</span>
          </div>
          <div className="ss-feat-grid">
            {levels
              .filter((l) => l % 5 === 0)
              .map((l) => {
                const fr = passReward(l, "free");
                const pr = passReward(l, "premium");
                return (
                  <div key={l} className={`ss-fc${l <= p.level ? " reached" : ""}`}>
                    <span className="ss-fc-lv">Уровень {l}</span>
                    <div className="ss-fc-art">
                      <RewardIco r={pr} big />
                    </div>
                    <b>{rewardText(pr)}</b>
                    <small>
                      <Ico name="crown" size={11} /> премиум
                    </small>
                    <div className="ss-fc-free">
                      <RewardIco r={fr} />
                      <span>{rewardText(fr)}</span>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      </div>
    </SecShell>
  );
}
