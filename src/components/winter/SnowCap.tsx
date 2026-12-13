"use client";

import { useEffect, useRef } from "react";

/**
 * Снежная шапка на верхней кромке панели (как на зимних карточках AnimeOn):
 * мягкий сугроб с бугорками, иней снизу. При движении мыши по панели снег
 * осыпается с кромки над курсором — мелкие снежинки падают и тают.
 *
 * Родителю нужен `position: relative` и видимое переполнение сверху.
 * Форма сугроба детерминирована по `seed`, поэтому SSR и клиент совпадают.
 */

const W = 1000;
const H = 30;

function drift(seed: number): string {
  let s = (seed * 9301 + 49297) % 233280;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  // Основная линия — 10 высоко на 30; бугорки разной ширины, иногда большой сугроб
  const base = 11;
  let d = `M0 ${H - 4}C6 ${base + 3} 16 ${base} 30 ${base}`;
  let x = 30;
  while (x < W - 40) {
    const w = 40 + rnd() * 90;
    const big = rnd() < 0.12;
    const h = big ? 5 + rnd() * 3 : 1.5 + rnd() * 3;
    const nx = Math.min(W - 30, x + w);
    d += `C${(x + w * 0.3).toFixed(1)} ${(base - h).toFixed(1)} ${(x + w * 0.7).toFixed(1)} ${(base - h).toFixed(1)} ${nx.toFixed(1)} ${base}`;
    x = nx;
  }
  d += `C${W - 16} ${base} ${W - 6} ${base + 3} ${W} ${H - 4}`;
  // Нижний край — неровный, с короткими «подтёками» снега
  x = W;
  while (x > 0) {
    const w = 30 + rnd() * 70;
    const nx = Math.max(0, x - w);
    const drip = rnd() < 0.25 ? 3 + rnd() * 3 : rnd() * 1.5;
    d += `Q${((x + nx) / 2).toFixed(1)} ${(H - 4 + drip).toFixed(1)} ${nx.toFixed(1)} ${H - 4}`;
    x = nx;
  }
  return d + "Z";
}

export function SnowCap({ seed = 1, className = "" }: { seed?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const cap = ref.current;
    const host = cap?.parentElement;
    if (!cap || !host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(hover: none)").matches) return;
    let last = 0;
    let live = 0;
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - last < 45 || live > 36) return;
      const r = cap.getBoundingClientRect();
      const x = e.clientX - r.left;
      if (x < 4 || x > r.width - 4) return;
      // сыплется, только когда курсор у верхней части панели
      if (e.clientY - r.top > 160) return;
      last = now;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const p = document.createElement("i");
        p.className = "snowcap-flake";
        const sz = 2 + Math.random() * 3;
        p.style.left = `${x + (Math.random() - 0.5) * 34}px`;
        p.style.width = p.style.height = `${sz.toFixed(1)}px`;
        p.style.setProperty("--dx", `${((Math.random() - 0.5) * 30).toFixed(0)}px`);
        p.style.setProperty("--dy", `${(40 + Math.random() * 60).toFixed(0)}px`);
        p.style.animationDuration = `${(0.9 + Math.random() * 0.8).toFixed(2)}s`;
        cap.appendChild(p);
        live++;
        p.addEventListener(
          "animationend",
          () => {
            p.remove();
            live--;
          },
          { once: true },
        );
      }
    };
    host.addEventListener("pointermove", onMove);
    return () => host.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <span ref={ref} className={`snowcap ${className}`} aria-hidden>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`sc-g${seed}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".55" stopColor="#eef5ff" />
            <stop offset="1" stopColor="#b9cfea" />
          </linearGradient>
        </defs>
        <path d={drift(seed)} fill={`url(#sc-g${seed})`} />
      </svg>
    </span>
  );
}
