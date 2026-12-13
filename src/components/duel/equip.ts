/** Что игрок поставил себе: поле боя и обложку карт (хранится в браузере, проверяется по купленному) */
import { ARENAS, BACKS, lookFilter } from "@/lib/cards/duel-shop";

const KEY = "anigalaxy:duel-equip";
export type Equip = { arena: string; back: string };
export function readEquip(): Equip {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Equip>;
    return { arena: v.arena ?? "arena-ice", back: v.back ?? "back-classic" };
  } catch {
    return { arena: "arena-ice", back: "back-classic" };
  }
}
export function writeEquip(e: Equip): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(e));
  } catch {
    /* приватный режим */
  }
}
export const arenaFilter = (id: string) => lookFilter(ARENAS.find((a) => a.id === id)?.look);
export const backFilter = (id: string) => lookFilter(BACKS.find((a) => a.id === id)?.look);
