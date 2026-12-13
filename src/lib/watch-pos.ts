"use client";

/**
 * Позиции просмотра: на какой секунде остановилась каждая серия.
 *
 * Одно хранилище для всех плееров — нашего (AniGalaxy, AniLiberty, CVH,
 * SameBand, AniBoom) и встроенного Kodik (он сообщает время через
 * postMessage). Ключ начинается с `animehub:`, поэтому позиции уезжают в
 * облако вместе с историей и продолжаются на другом устройстве.
 *
 * Формат: { [titleId]: { [s1e5]: { t: секунды, d?: длительность, at: мс } } }.
 * Досмотренная серия (≥ 95 %) хранится с t = 0 — в следующий раз с начала.
 */

const KEY = "animehub:watchpos:v1";
/** Старое хранилище нашего плеера: { [titleId]: { e5: секунды } } */
const LEGACY_KEY = "ag:altpos";
/** Сколько тайтлов держим (старые вытесняются) */
const MAX_TITLES = 160;
/** Меньше — продолжать нет смысла */
const MIN_RESUME = 20;

export interface WatchPos {
  t: number;
  d?: number;
  at: number;
}

type PosMap = Record<string, Record<string, WatchPos>>;

export function epKey(season: number, episode: number): string {
  return `s${season || 1}e${episode || 1}`;
}

function load(): PosMap {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as PosMap) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function store(map: PosMap): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    /* приватный режим или квота — просто без продолжения */
  }
}

function legacy(titleId: string, episode: number): number {
  try {
    const raw = window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, Record<string, number>>;
    const v = map[titleId]?.[`e${episode}`];
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

/** Последняя запись по тайтлу (для вытеснения старых) */
function lastAt(per: Record<string, WatchPos>): number {
  let max = 0;
  for (const p of Object.values(per)) if (p?.at > max) max = p.at;
  return max;
}

/** Сохранить позицию серии */
export function savePosition(
  titleId: string,
  season: number,
  episode: number,
  seconds: number,
  duration?: number,
): void {
  if (typeof window === "undefined" || !titleId || !Number.isFinite(seconds) || seconds < 5) return;
  const d = duration && Number.isFinite(duration) && duration > 60 ? Math.round(duration) : undefined;
  const done = d ? seconds >= d * 0.95 : false;
  const map = load();
  const per = (map[titleId] = map[titleId] ?? {});
  per[epKey(season, episode)] = { t: done ? 0 : Math.floor(seconds), ...(d ? { d } : {}), at: Date.now() };
  const ids = Object.keys(map);
  if (ids.length > MAX_TITLES) {
    ids
      .sort((a, b) => lastAt(map[b]) - lastAt(map[a]))
      .slice(MAX_TITLES)
      .forEach((id) => delete map[id]);
  }
  store(map);
}

/** Сохранённая позиция серии (t = 0, если нет) */
export function readPosition(titleId: string, season: number, episode: number, legacyId?: string): WatchPos {
  if (typeof window === "undefined" || !titleId) return { t: 0, at: 0 };
  const hit = load()[titleId]?.[epKey(season, episode)];
  if (hit) return hit;
  // Позиции старого формата лежали по material-id Kodik и без сезона
  const old = legacy(legacyId ?? titleId, episode);
  return { t: old, at: 0 };
}

/** С какой секунды продолжить серию (0 — с начала) */
export function resumeSeconds(titleId: string, season: number, episode: number, legacyId?: string): number {
  const p = readPosition(titleId, season, episode, legacyId);
  if (p.t < MIN_RESUME) return 0;
  if (p.d && p.t >= p.d * 0.95) return 0;
  return p.t;
}

/** Доля просмотра серии 0…1 (для полосок прогресса) */
export function positionRatio(titleId: string, season: number, episode: number): number {
  const p = readPosition(titleId, season, episode);
  return p.d && p.t > 0 ? Math.min(1, p.t / p.d) : 0;
}

/** «12:34» / «1:02:03» */
export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}
