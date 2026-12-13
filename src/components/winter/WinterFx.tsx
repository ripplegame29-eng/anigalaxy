"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useWinter } from "@/lib/winter";

/**
 * Зимний слой поверх всего сайта: класс `ag-winter` на <html> (по нему
 * winter.css кладёт снежные шапки и иней) и снегопад на canvas. Снег — спрайты, отрисованные один раз, кадр за кадром только
 * drawImage; на скрытой вкладке цикл стоит, при reduced-motion — статичен.
 */
export function WinterFx() {
  const on = useWinter();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("ag-winter", on);
    return () => root.classList.remove("ag-winter");
  }, [on]);

  const path = usePathname() ?? "";
  // Над плеером и читалкой снег мешает
  const calm = /^\/(title|watch-together|manga\/[^/]+\/read|read)\b/.test(path);

  if (!on) return null;
  return (
    <>
      {calm ? null : <Snowfall />}
      {calm ? null : <div className="agw-frost" aria-hidden />}
    </>
  );
}

/* --------------------------- Снегопад ----------------------------- */

function sprite(r: number, blur: number): HTMLCanvasElement {
  const s = Math.ceil((r + blur) * 2 + 2);
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(Math.min(0.9, r / (r + blur)), "rgba(235,245,255,.85)");
  grd.addColorStop(1, "rgba(220,235,255,0)");
  g.fillStyle = grd;
  g.beginPath();
  g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
  g.fill();
  return c;
}

function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.matchMedia("(max-width: 767px)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Три слоя глубины: мелкие резкие, средние, крупные размытые
    const SPRITES = [sprite(1.2, 0.8), sprite(2.2, 1.6), sprite(3.6, 4.5)];

    let W = 0;
    let H = 0;
    type Flake = { x: number; y: number; z: number; v: number; a: number; ph: number; o: number };
    let flakes: Flake[] = [];
    const make = (y?: number): Flake => {
      const z = Math.random() < 0.62 ? 0 : Math.random() < 0.8 ? 1 : 2;
      return {
        x: Math.random() * W,
        y: y ?? Math.random() * H,
        z,
        v: (0.35 + Math.random() * 0.45) * (0.7 + z * 0.5),
        a: 0.3 + Math.random() * 0.9,
        ph: Math.random() * Math.PI * 2,
        o: z === 2 ? 0.35 + Math.random() * 0.25 : 0.45 + Math.random() * 0.5,
      };
    };
    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cv.style.width = `${W}px`;
      cv.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = small ? 42 : Math.max(50, Math.min(140, Math.round((W * H) / 15000)));
      while (flakes.length < want) flakes.push(make());
      flakes = flakes.slice(0, want);
    };
    resize();
    window.addEventListener("resize", resize);

    let raf = 0;
    let last = performance.now();
    let wind = 0;
    const draw = (t: number) => {
      const dt = Math.min(48, t - last) / 16.67;
      last = t;
      wind = Math.sin(t / 7000) * 0.35 + Math.sin(t / 2300) * 0.12;
      ctx.clearRect(0, 0, W, H);
      for (const f of flakes) {
        if (!still) {
          f.y += f.v * dt;
          f.x += (Math.sin(t / 1400 + f.ph) * 0.25 * f.a + wind * (0.6 + f.z * 0.4)) * dt;
          if (f.y > H + 12) Object.assign(f, make(-12));
          if (f.x > W + 12) f.x = -12;
          else if (f.x < -12) f.x = W + 12;
        }
        const s = SPRITES[f.z];
        ctx.globalAlpha = f.o;
        ctx.drawImage(s, f.x - s.width / 2, f.y - s.height / 2);
      }
      ctx.globalAlpha = 1;
      if (!still && !document.hidden) raf = requestAnimationFrame(draw);
      else raf = 0;
    };
    const onVis = () => {
      if (!document.hidden && !raf && !still) {
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={ref} className="agw-snow" aria-hidden />;
}
