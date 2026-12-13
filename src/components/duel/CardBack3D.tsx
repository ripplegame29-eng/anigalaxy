"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** Параллакс слоёв рубашки по углам наклона (rx, ry в градусах) */
function backVars(el: HTMLElement, rx: number, ry: number) {
  const set = (k: string, v: number, u = "px") => el.style.setProperty(k, v.toFixed(2) + u);
  set("--wx", -ry * 0.9);
  set("--wy", rx * 0.9);
  set("--ex", -ry * 0.42);
  set("--ey", rx * 0.42);
  set("--fx", ry * 0.14);
  set("--fy", -rx * 0.14);
  set("--dx", ry * 0.4);
  set("--dy", -rx * 0.4);
  set("--edge-x", -ry * 0.22);
  set("--edge-y", rx * 0.16);
  set("--gx", 50 + (ry / 26) * 42, "%");
  set("--gy", 45 - (rx / 26) * 42, "%");
  set("--fa", 118 + ry * 1.4, "deg");
  set("--glx", 50 - (ry / 26) * 45, "%");
  set("--gly", 50 + (rx / 24) * 35, "%");
  const mag = Math.min(1, (Math.abs(rx) + Math.abs(ry)) / 24);
  set("--glare", 0.18 + mag * 0.42, "");
  set("--glint", 0.28 + mag * 0.56, "");
}

/** Объёмная рубашка карт лиги: 3 слоя (лучи, эмблема, рамка-окно) + стекло и фольга.
 *  Наклон за курсором, в покое — медленное «дыхание». */
export function CardBack3D({ id, color, name, flat = false }: { id: string; color: string; name?: string; flat?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || flat) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rx = 0;
    let ry = 0;
    let tx = 0;
    let ty = 0;
    let hover = false;
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      if (!hover) {
        tx = still ? 0 : Math.sin(t * 0.7) * 5;
        ty = still ? 0 : Math.sin(t * 0.45 + 1) * 11;
      }
      rx += (tx - rx) * 0.12;
      ry += (ty - ry) * 0.12;
      el.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      backVars(el, rx, ry);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      hover = true;
      tx = (0.5 - py) * 24;
      ty = (px - 0.5) * 26;
    };
    const leave = () => {
      hover = false;
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [flat]);

  const b = `/duel/backs`;
  return (
    <div className={`cb3${flat ? " flat" : ""}`} style={{ "--lc": color, "--mask": `url(${b}/emb-${id}.webp?v=3)` } as CSSProperties}>
      <div className="cb3-card" ref={ref}>
        <i className="cb3-shadow" aria-hidden />
        <div className="cb3-win">
          <div className="cb3-well">
            { }
            <img src={`${b}/well-${id}.webp?v=3`} alt="" />
            <i className="cb3-rays" aria-hidden />
          </div>
          <div className="cb3-emb-sh" aria-hidden>
            { }
            <img src={`${b}/emb-${id}.webp?v=3`} alt="" />
          </div>
          <div className="cb3-emb">
            { }
            <img src={`${b}/emb-${id}.webp?v=3`} alt="" />
            <i className="cb3-glint" aria-hidden />
          </div>
          <div className="cb3-frame">
            { }
            <img src={`${b}/frame-${id}.webp?v=3`} alt="" />
          </div>
          <i className="cb3-dust" aria-hidden />
          <div className="cb3-brand">
            <b>AniGalaxy</b>
            <small>{name ? `${name} · ` : ""}Зимняя сказка</small>
          </div>
          <i className="cb3-foil" aria-hidden />
          <i className="cb3-rim" aria-hidden />
        </div>
      </div>
    </div>
  );
}

/** Карта, которую можно крутить: тянуть мышью/пальцем по горизонтали, клик — перевернуть.
 *  Спереди — сама карта, сзади — рубашка лиги. */
export function FlipCard({ children, back }: { children: ReactNode; back: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const back = el.querySelector<HTMLElement>(".flc-b");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ang = 0;
    let target = 0;
    let tiltX = 0;
    let tiltT = 0;
    let drag = false;
    let moved = 0;
    let lastX = 0;
    let vel = 0;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      if (!drag) {
        const sway = still ? 0 : Math.sin(t * 0.6) * 7;
        ang += (target + sway - ang) * 0.09;
      }
      tiltX += (tiltT - tiltX) * 0.1;
      el.style.transform = `rotateX(${tiltX.toFixed(2)}deg) rotateY(${ang.toFixed(2)}deg)`;
      if (back) {
        const d = ((((ang - 180) % 360) + 540) % 360) - 180; /* отклонение от «рубашкой к нам» */
        backVars(back, tiltX * 2.2, Math.max(-30, Math.min(30, -d * 1.7)));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const down = (e: PointerEvent) => {
      drag = true;
      moved = 0;
      vel = 0;
      lastX = e.clientX;
      el.setPointerCapture(e.pointerId);
      el.classList.add("grab");
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tiltT = ((r.top + r.height / 2 - e.clientY) / r.height) * 14;
      if (!drag) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      moved += Math.abs(dx);
      vel = dx * 0.6;
      ang += dx * 0.6;
    };
    const up = () => {
      if (!drag) return;
      drag = false;
      el.classList.remove("grab");
      if (moved < 4) target = Math.round(ang / 180) * 180 + 180;
      else target = Math.round((ang + vel * 6) / 180) * 180;
    };
    const leave = () => {
      tiltT = 0;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);
  return (
    <div className="flc">
      <div className="flc-in" ref={ref}>
        <div className="flc-f">{children}</div>
        <div className="flc-b">{back}</div>
      </div>
    </div>
  );
}
