"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { createPortal } from "react-dom";
import { cardDef } from "@/lib/cards/catalog";
import { RANKS } from "@/lib/cards/config";
import { sfx, type Sfx } from "@/lib/cards/sound";
import { GameCard } from "../../cards/GameCard";
import "./packopen.css";

type Stage = "drop" | "pack" | "burst" | "flip" | "pick" | "done" | "fly";

export interface PackOpenProps {
  /** Карты из пака (id каталога) */
  cards: string[];
  /** true — пак «выбери 1 из 3»: после переворота игрок выбирает одну */
  pick?: boolean;
  /** Карты, которых не было в коллекции до открытия */
  fresh?: string[];
  title: string;
  /** Сколько паков открыто разом (для подписи ×N) */
  packs?: number;
  /** false — сразу к рубашкам (продолжение незавершённого выбора) */
  intro?: boolean;
  onPick?: (i: number) => Promise<boolean>;
  onClose: () => void;
  /** Рубашка лиги из /duel/backs */
  backId?: string;
}

const PACK_ART = "/cards/pack.webp?v=7";
const BACKS = "/duel/backs";
const rankOf = (id: string) => cardDef(id)?.rank ?? 0;
const play = (n: Sfx) => sfx(n);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Полноэкранное открытие пака: падение, надрыв по линии, взрыв, рубашки и переворот */
export function PackOpen({ cards, pick = false, fresh = [], title, packs = 1, intro = true, onPick, onClose, backId = "diamond" }: PackOpenProps) {
  const n = cards.length;
  const best = cards.reduce((m, c) => Math.max(m, rankOf(c)), 0);
  const [stage, setStage] = useState<Stage>(intro ? "drop" : "flip");
  const [up, setUp] = useState<number[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [flash, setFlash] = useState<{ k: number; c: string; big: boolean } | null>(null);
  const [cut, setCut] = useState(0);
  const [banner, setBanner] = useState<{ k: number; r: number; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const packRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; w: number } | null>(null);
  const tilt = useRef({ x: 0, y: 0 });

  /* падение пака → готов к надрыву */
  useEffect(() => {
    if (stage !== "drop") return;
    play("charge");
    const t = window.setTimeout(() => setStage("pack"), 1150);
    return () => window.clearTimeout(t);
  }, [stage]);

  /* после взрыва — рубашки */
  useEffect(() => {
    if (stage !== "burst") return;
    const t = window.setTimeout(() => setStage("flip"), 1250);
    return () => window.clearTimeout(t);
  }, [stage]);

  /* карты вылетают из центра сцены в свои слоты: считаем смещение до отрисовки */
  useLayoutEffect(() => {
    if (stage !== "flip" && stage !== "burst") return;
    const el = root.current;
    if (!el) return;
    const st = el.querySelector<HTMLElement>(".pko-row")?.getBoundingClientRect();
    if (!st) return;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.46;
    el.querySelectorAll<HTMLElement>(".pko-c").forEach((c) => {
      const r = c.getBoundingClientRect();
      c.style.setProperty("--fx", `${cx - (r.left + r.width / 2)}px`);
      c.style.setProperty("--fy", `${cy - (r.top + r.height / 2)}px`);
    });
  }, [stage]);

  const tear = useCallback(() => {
    if (stage !== "pack") return;
    setCut(1);
    play("burst");
    setFlash({ k: Date.now(), c: RANKS[best].color, big: best >= 3 });
    setStage("burst");
  }, [stage, best]);

  const upRef = useRef<number[]>([]);
  const flipOne = useCallback(
    (i: number) => {
      if (stage !== "flip" || upRef.current.includes(i)) return;
      const next = [...upRef.current, i];
      upRef.current = next;
      setUp(next);
      const r = rankOf(cards[i]);
      play(`reveal${Math.min(4, r)}` as Sfx);
      if (r >= 3) setFlash({ k: Date.now() + i, c: RANKS[r].color, big: r >= 4 });
      if (r >= 2) setBanner({ k: Date.now() + i, r, name: cardDef(cards[i])?.name ?? "" });
      if (next.length >= n) window.setTimeout(() => setStage(pick ? "pick" : "done"), 900);
    },
    [stage, cards, n, pick],
  );

  const flipAll = useCallback(async () => {
    const order = cards.map((_, i) => i).filter((i) => !upRef.current.includes(i));
    // от слабых к сильным: лучшая карта открывается последней
    order.sort((a, b) => rankOf(cards[a]) - rankOf(cards[b]));
    for (const i of order) {
      flipOne(i);
      await wait(n > 6 ? 140 : 280);
    }
  }, [cards, flipOne, n]);

  const choose = async (i: number) => {
    if (stage !== "pick" || busy || !onPick) return;
    setBusy(true);
    const ok = await onPick(i);
    setBusy(false);
    if (!ok) return;
    const el = root.current?.querySelectorAll<HTMLElement>(".pko-c")[i];
    if (el) {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--cx", `${window.innerWidth / 2 - (r.left + r.width / 2)}px`);
    }
    setChosen(i);
    play(`reveal${Math.min(4, rankOf(cards[i]))}` as Sfx);
    setStage("done");
  };

  const take = async () => {
    if (stage !== "done") return;
    const el = root.current;
    const tgt = el?.querySelector<HTMLElement>(".pko-coll")?.getBoundingClientRect();
    if (el && tgt) {
      el.querySelectorAll<HTMLElement>(".pko-c").forEach((c, i) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty("--tx", `${tgt.left + tgt.width / 2 - (r.left + r.width / 2)}px`);
        c.style.setProperty("--ty", `${tgt.top + tgt.height / 2 - (r.top + r.height / 2)}px`);
        c.style.setProperty("--d", `${i * 70}ms`);
      });
    }
    play("star");
    setStage("fly");
    await wait(900 + n * 70);
    onClose();
  };

  /* клавиатура: пробел/Enter — следующий шаг, Esc — закрыть в конце */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (stage === "pack") tear();
        else if (stage === "flip") {
          const order = cards.map((_, i) => i).filter((i) => !up.includes(i));
          if (order.length) flipOne(order[0]);
        } else if (stage === "done") void take();
      } else if (e.code === "Escape" && stage === "done") void take();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* надрыв: ведём по линии сверху пака */
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (stage !== "pack") return;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientY - r.top > r.height * 0.26) return;
    drag.current = { x: e.clientX, w: r.width };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const p = packRef.current;
    if (p && stage === "pack") {
      const r = p.getBoundingClientRect();
      tilt.current = { x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 };
      p.style.setProperty("--tx", tilt.current.x.toFixed(3));
      p.style.setProperty("--ty", tilt.current.y.toFixed(3));
    }
    if (!drag.current) return;
    const k = Math.min(1, Math.abs(e.clientX - drag.current.x) / (drag.current.w * 0.85));
    setCut(k);
    if (k >= 1) {
      drag.current = null;
      tear();
    }
  };
  const upPtr = () => {
    if (!drag.current) return;
    drag.current = null;
    if (cut > 0.62) tear();
    else setCut(0);
  };

  /* 3D-наклон карты за курсором и блик */
  const tiltCard = (e: RPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${((x - 0.5) * 22).toFixed(1)}deg`);
    el.style.setProperty("--ry", `${((0.5 - y) * 16).toFixed(1)}deg`);
    el.style.setProperty("--gx", `${(x * 100).toFixed(0)}%`);
    el.style.setProperty("--gy", `${(y * 100).toFixed(0)}%`);
  };
  const untilt = (e: RPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  const cols = n <= 6 ? n : Math.ceil(n / 2);
  const rows = n <= 6 ? [cards.map((_, i) => i)] : [cards.map((_, i) => i).slice(0, cols), cards.map((_, i) => i).slice(cols)];
  const opened = up.length;
  const showCards = stage !== "drop" && stage !== "pack";

  const hint =
    stage === "pack"
      ? "Проведите по линии отрыва или нажмите пробел"
      : stage === "flip"
        ? "Нажмите на карту или пробел, чтобы перевернуть"
        : "";

  return createPortal(
    <div
      ref={root}
      className={`pko s-${stage} best${best}${n > 6 ? " many" : ""}`}
      style={{ "--bc": RANKS[best].color, "--cols": cols, "--ch": n <= 3 ? "50vh" : n <= 6 ? "40vh" : "30vh" } as CSSProperties}
      role="dialog"
      aria-label={title}
    >
      <div className="pko-bg" aria-hidden />
      <div className="pko-aurora" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <div className="pko-beam" aria-hidden />
      <div className="pko-snow" aria-hidden>
        {Array.from({ length: 36 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 53) % 100}%`, animationDelay: `${-(i * 0.73) % 9}s`, animationDuration: `${7 + (i % 5) * 1.6}s`, "--s": `${2 + (i % 4)}px` } as CSSProperties} />
        ))}
      </div>
      <svg className="pko-circle" viewBox="0 0 400 400" aria-hidden>
        <circle cx="200" cy="200" r="196" />
        <circle cx="200" cy="200" r="170" strokeDasharray="2 7" />
        <circle cx="200" cy="200" r="120" />
        <polygon points="200,34 344,283 56,283" />
        <polygon points="200,366 56,117 344,117" />
        <circle cx="200" cy="200" r="60" strokeDasharray="14 6" />
      </svg>

      <header className="pko-top">
        <div className="pko-ttl">
          <b>{title}</b>
          <small>{pick ? "Выбор 1 из 3" : packs > 1 ? `${packs} паков · ${n} лучших карт` : `${n} карт`}</small>
        </div>
        <div className="pko-coll" title="Коллекция">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path fill="currentColor" d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 2v14h10V5H7zm-4 2h1v12a2 2 0 0 0 2 2h9v1H6a3 3 0 0 1-3-3V7z" />
          </svg>
          {stage === "fly" ? <em className="pko-plus">+{chosen !== null ? 1 : n}</em> : null}
          {showCards ? (
            <span>
              <b>{opened}</b> / {n}
            </span>
          ) : (
            <span>Коллекция</span>
          )}
        </div>
      </header>

      {!showCards || stage === "burst" ? (
        <div className="pko-packwrap">
          <div ref={packRef} className={`pko-pack${cut > 0 ? " cutting" : ""}`} style={{ "--cut": cut } as CSSProperties} onPointerDown={down} onPointerMove={move} onPointerUp={upPtr} onPointerCancel={upPtr} onClick={tear}>
            <div className="pko-pack-body">
              <img src={PACK_ART} alt="" draggable={false} />
              <i className="pko-foil" />
            </div>
            <div className="pko-pack-cap">
              <img src={PACK_ART} alt="" draggable={false} />
            </div>
            <div className="pko-tear">
              <i className="pko-tear-line" />
              <i className="pko-tear-cut" />
              <i className="pko-tear-dot" />
              {cut > 0 ? (
                <span className="pko-tear-sparks" style={{ left: `${cut * 100}%` }}>
                  {Array.from({ length: 8 }, (_, k) => (
                    <i key={k} style={{ "--a": `${k * 45 + 10}deg`, animationDelay: `${k * 0.05}s` } as CSSProperties} />
                  ))}
                </span>
              ) : null}
            </div>
            {packs > 1 ? <em className="pko-mult">×{packs}</em> : null}
          </div>
          <i className="pko-shadow" />
          {stage === "pack" ? (
            <>
              <i className="pko-land" aria-hidden />
              <div className="pko-orbit" aria-hidden>
                {Array.from({ length: 14 }, (_, k) => (
                  <i key={k} style={{ "--o": `${(k * 360) / 14}deg`, "--od": `${-(k * 0.6)}s`, "--os": `${0.6 + (k % 3) * 0.3}` } as CSSProperties} />
                ))}
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {stage === "burst" ? (
        <div className="pko-burst" aria-hidden>
          <i className="pko-pillar" />
          <i className="pko-lines" />
          <i className="pko-ring a" />
          <i className="pko-ring b" />
          <i className="pko-ring c" />
          <b className="pko-sfx">ドドン!</b>
          {Array.from({ length: 26 }, (_, i) => (
            <i key={i} className="pko-shard" style={{ "--a": `${(i * 360) / 26 + (i % 3) * 7}deg`, "--r": `${30 + ((i * 37) % 26)}vmin`, "--z": `${0.5 + (i % 4) * 0.25}` } as CSSProperties} />
          ))}
        </div>
      ) : null}

      {stage === "pick" || (stage === "done" && pick) ? (
        <div className="pko-pickh" key={stage}>
          <b>{stage === "pick" ? "Выберите одну карту" : "Карта в коллекции!"}</b>
          <small>{stage === "pick" ? "Две другие превратятся в пыль" : "Остальные карты стали пылью"}</small>
        </div>
      ) : null}

      {showCards ? (
        <div className="pko-stage">
          {rows.map((row, ri) => (
            <div className="pko-row" key={ri}>
              {row.map((i) => {
                const id = cards[i];
                const r = rankOf(id);
                const d = cardDef(id);
                const isUp = up.includes(i);
                const mid = (row.length - 1) / 2;
                const off = row.indexOf(i) - mid;
                const lost = chosen !== null && chosen !== i;
                return (
                  <div
                    key={i}
                    className={`pko-c r${r}${isUp ? " up" : ""}${chosen === i ? " chosen" : ""}${lost ? " lost" : ""}`}
                    style={{ "--rc": RANKS[r].color, "--i": i, "--rot": `${n <= 6 ? off * 3 : 0}deg`, "--lift": `${n <= 6 ? Math.abs(off) * Math.abs(off) * 7 : 0}px` } as CSSProperties}
                  >
                    <div
                      className="pko-c-in"
                      role="button"
                      tabIndex={0}
                      aria-label={isUp ? d?.name : "Перевернуть карту"}
                      onClick={() => (stage === "pick" ? void choose(i) : flipOne(i))}
                      onPointerMove={tiltCard}
                      onPointerLeave={untilt}
                    >
                      <div className="pko-c-flip">
                        <span className="pko-back">
                          <img className="w" src={`${BACKS}/well-${backId}.webp?v=3`} alt="" draggable={false} />
                          <img className="e" src={`${BACKS}/emb-${backId}.webp?v=3`} alt="" draggable={false} />
                          <img className="f" src={`${BACKS}/frame-${backId}.webp?v=3`} alt="" draggable={false} />
                          <i className="pko-back-glow" />
                        </span>
                        <span className="pko-front">
                          <GameCard cardId={id} stats={false} live sizes="320px" />
                          <i className="pko-front-shine" />
                          <i className="pko-glare" />
                        </span>
                      </div>
                      {r >= 2 ? (
                        <span className="pko-aura" aria-hidden>
                          {Array.from({ length: 6 }, (_, k) => (
                            <i key={k} style={{ left: `${12 + k * 15}%`, animationDelay: `${k * 0.35}s` }} />
                          ))}
                        </span>
                      ) : null}
                      {(isUp && r >= 2) || chosen === i ? <i className="pko-rays" aria-hidden /> : null}
                      {isUp && fresh.includes(id) ? <u className="pko-new">Новая</u> : null}
                      {isUp ? (
                        <span className="pko-pop" aria-hidden>
                          <i className="ring" />
                          {Array.from({ length: r >= 2 ? 16 : 10 }, (_, k) => (
                            <i key={k} style={{ "--a": `${(k * 360) / (r >= 2 ? 16 : 10)}deg`, "--d": (r >= 2 ? 0.62 : 0.45) + (k % 3) * 0.12 } as CSSProperties} />
                          ))}
                        </span>
                      ) : null}
                    </div>
                    <div className="pko-cap">
                      {isUp ? (
                        <>
                          <b>{d?.name}</b>
                          <em>
                            <i>{RANKS[r].short}</i> {RANKS[r].name}
                          </em>
                        </>
                      ) : null}
                    </div>
                    {lost ? <span className="pko-dust">в пыль</span> : null}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}

      {banner ? (
        <div key={banner.k} className={`pko-banner r${banner.r}`} style={{ "--rc": RANKS[banner.r].color } as CSSProperties} aria-hidden onAnimationEnd={(e) => e.target === e.currentTarget && setBanner(null)}>
          <i />
          <b>{RANKS[banner.r].name}</b>
          <small>{banner.name}</small>
        </div>
      ) : null}

      {flash ? <i key={flash.k} className={`pko-flash${flash.big ? " big" : ""}`} style={{ "--fc": flash.c } as CSSProperties} aria-hidden /> : null}

      <footer className="pko-foot">
        {hint ? <p className="pko-hint">{hint}</p> : null}
        {stage === "flip" ? (
          <button type="button" className="pko-btn ghost" onClick={() => void flipAll()}>
            Перевернуть все
          </button>
        ) : null}
        {stage === "done" ? (
          <button type="button" className="pko-btn" onClick={() => void take()}>
            Забрать в коллекцию
          </button>
        ) : null}
      </footer>
    </div>,
    document.body,
  );
}
