"use client";

/**
 * Музыка «Битвы вселенных»: один плеер на всю игру.
 * В меню играет duel-menu.mp3, в бою — bleach-battle.m4a. Громкость берётся из общих настроек
 * (переключатель «Звук» и ползунок «Музыка»), поэтому кнопка выключения работает и в меню, и в бою.
 */

export const MENU_TRACK = "/audio/duel-menu.mp3";
export const BATTLE_TRACK = "/audio/bleach-battle.m4a";
const SET_KEY = "anigalaxy:duel-settings";
/** Потолок громкости: музыка не должна перебивать звуки боя */
const MAX_LEVEL = 0.5;

let el: HTMLAudioElement | null = null;
let src = "";
let want = 0;
let fade: ReturnType<typeof setInterval> | null = null;
let unlock: (() => void) | null = null;

/** Громкость музыки по сохранённым настройкам: 0, если звук выключен или ползунок в нуле */
export function readDuelMusicLevel(): number {
  try {
    const raw = window.localStorage.getItem(SET_KEY);
    const s = raw ? (JSON.parse(raw) as { sound?: boolean; music?: number }) : {};
    const on = s.sound ?? true;
    const m = typeof s.music === "number" ? s.music : 50;
    return on && m > 0 ? (m / 100) * MAX_LEVEL : 0;
  } catch {
    return MAX_LEVEL / 2;
  }
}

function stopFade(): void {
  if (fade) clearInterval(fade);
  fade = null;
}

function fadeTo(a: HTMLAudioElement, to: number, ms: number, done?: () => void): void {
  stopFade();
  const from = a.volume;
  const t0 = performance.now();
  fade = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    a.volume = Math.min(1, Math.max(0, from + (to - from) * k));
    if (k >= 1) {
      stopFade();
      done?.();
    }
  }, 40);
}

function disarm(): void {
  if (!unlock) return;
  window.removeEventListener("pointerdown", unlock);
  window.removeEventListener("keydown", unlock);
  unlock = null;
}

/** Браузер не дал играть без жеста: стартуем с первого нажатия на странице */
function armUnlock(a: HTMLAudioElement): void {
  disarm();
  unlock = () => {
    disarm();
    if (want > 0) void a.play().then(() => fadeTo(a, want, 1200)).catch(() => undefined);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

/** Играет трек с плавным входом. Уровень 0 — плавно выключает. */
export function playDuelMusic(track: string, level: number): void {
  if (typeof window === "undefined") return;
  want = Math.min(1, Math.max(0, level));
  if (!el || src !== track) {
    el?.pause();
    disarm();
    stopFade();
    el = new Audio(track);
    el.loop = true;
    el.volume = 0;
    src = track;
  }
  const a = el;
  if (want === 0) {
    disarm();
    if (!a.paused) fadeTo(a, 0, 500, () => a.pause());
    return;
  }
  if (!a.paused) {
    fadeTo(a, want, 400);
    return;
  }
  a.volume = 0;
  a.play().then(() => (want > 0 ? fadeTo(a, want, 1500) : a.pause())).catch(() => armUnlock(a));
}

/** Плавно останавливает музыку (при выходе из игры) */
export function stopDuelMusic(): void {
  want = 0;
  disarm();
  if (el && !el.paused) {
    const a = el;
    fadeTo(a, 0, 500, () => a.pause());
  }
}
