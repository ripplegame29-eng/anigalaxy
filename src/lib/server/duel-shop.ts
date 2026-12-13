/** Магазин «Битвы вселенных»: покупки за алмазы и пыль, учёт купленного */

import type { Database } from "./sqlite";
import { transaction } from "./sqlite";
import { addCard, addMoney, fail } from "./cards";
import { ARENAS, BACKS, dayKey, shopItem } from "../cards/duel-shop";

type Res<T> = { ok: true; value: T } | { ok: false; error: string };

export function duelShopState(db: Database, userId: number): { owned: string[]; day: string } {
  const rows = db.prepare("SELECT item_id FROM duel_cosmetics WHERE user_id = ?").all(userId) as { item_id: string }[];
  return { owned: rows.map((r) => r.item_id), day: dayKey() };
}

export function duelBuy(db: Database, userId: number, itemId: string, now = Date.now()): Res<{ owned: string[] }> {
  const it = shopItem(itemId, now);
  if (!it) return fail("Товар не найден или уже сменился");
  if (it.price <= 0) return fail("Это уже ваше");
  return transaction(db, (): Res<{ owned: string[] }> => {
    const has = db.prepare("SELECT 1 FROM duel_cosmetics WHERE user_id = ? AND item_id = ?").get(userId, it.id);
    if (has) return fail(it.kind === "card" ? "Эту карточку дня вы уже купили" : "Уже куплено");
    if (!addMoney(db, userId, it.cur, -it.price)) return fail(it.cur === "dust" ? "Не хватает пыли" : it.cur === "packs" ? "Не хватает жетонов" : "Не хватает алмазов");
    if (it.kind === "card" && it.cardId) addCard(db, userId, it.cardId, now);
    db.prepare("INSERT INTO duel_cosmetics (user_id, item_id, bought_at) VALUES (?, ?, ?)").run(userId, it.id, now);
    return { ok: true, value: duelShopState(db, userId) };
  });
}

export const DUEL_ITEMS = [...ARENAS, ...BACKS];
