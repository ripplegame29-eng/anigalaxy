"use client";

import { useSyncExternalStore } from "react";

/**
 * Зимнее оформление сайта: снег, гирлянда под шапкой, снежные шапки на
 * карточках. Само включается с 1 декабря по конец февраля; зритель может
 * выключить его кнопкой-снежинкой в шапке (выбор уезжает в облако).
 */

const KEY = "anigalaxy:winter";
const EVENT = "ag-winter-change";

/** Зимний сезон по календарю: декабрь, январь, февраль */
export function isWinterSeason(date = new Date()): boolean {
  const m = date.getMonth();
  return m === 11 || m === 0 || m === 1;
}

function read(): boolean {
  try {
    const v = window.localStorage.getItem(KEY);
    if (v === "1") return true;
    if (v === "0") return false;
  } catch {
    /* недоступно — по календарю */
  }
  return isWinterSeason();
}

export function setWinter(on: boolean): void {
  try {
    window.localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* приватный режим */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Включено ли зимнее оформление (на сервере — выключено) */
export function useWinter(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
