/**
 * Хронология франшизы по графу связей Shikimori.
 *
 * Раньше части искались по похожему названию — так в ленту попадали чужие
 * тайтлы («Квартет из альтернативного мира» у Re:Zero), а части с другим
 * названием терялись. Теперь берём граф `franchise` Shikimori и идём от
 * текущего тайтла только по сюжетным связям (сиквел, приквел, побочная
 * история, полная/сокращённая версия). Спин-оффы добавляем, но дальше них не
 * идём; «по персонажам» и «другое» отбрасываем. Каждой части ищем материал
 * в Kodik по shikimori_id; если его нет — карточка показывается без ссылки.
 */
import "server-only";
import { toCard } from "./anime";
import { franchise as franchiseByTitle, search, withCache } from "./kodik";
import { franchiseGraph, shikimoriPoster, type FranchiseNode } from "./shikimori";
import type { AnimeCard } from "./types";

const MINUTE = 60_000;

/** Связи, по которым идём дальше */
const STORY = new Set([
  "sequel",
  "prequel",
  "side_story",
  "parent_story",
  "summary",
  "full_story",
  "alternative_version",
]);
/** Связи, которые добавляют часть, но дальше не ведут */
const LEAF = new Set(["spin_off"]);

/** Формат Shikimori (по-русски) → формат Kodik */
function kindOf(node: FranchiseNode): string | undefined {
  const k = (node.kind ?? "").toLowerCase();
  if (k.includes("реклама")) return "cm";
  if (k.includes("клип")) return "music";
  if (k.includes("tv спец")) return "tv_special";
  if (k.includes("спец")) return "special";
  if (k.includes("фильм")) return "movie";
  if (k.includes("ova")) return "ova";
  if (k.includes("ona")) return "ona";
  if (k.includes("tv")) return "tv";
  return undefined;
}

export interface FranchiseEntry {
  /** id тайтла на сайте (Kodik); null — на сайте его нет */
  id: string | null;
  shikimoriId: number;
  title: string;
  year?: number;
  kind?: string;
  poster?: string;
  current: boolean;
}

/** Части франшизы, связанные с тайтлом сюжетом, в порядке выхода */
async function byGraph(card: AnimeCard): Promise<FranchiseEntry[] | null> {
  const start = card.shikimoriId;
  const graph = await franchiseGraph(start);
  if (!start || !graph || !graph.nodes.length) return null;

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  if (!byId.has(start)) return null;

  // Связи в обе стороны: у Shikimori пара «сиквел/приквел» есть не всегда
  const adj = new Map<number, { to: number; relation: string }[]>();
  const add = (a: number, b: number, relation: string) => {
    const list = adj.get(a) ?? [];
    list.push({ to: b, relation });
    adj.set(a, list);
  };
  for (const link of graph.links) {
    const relation = String(link.relation ?? "").toLowerCase().replace("-", "_");
    add(link.source_id, link.target_id, relation);
    add(link.target_id, link.source_id, relation);
  }

  const picked = new Set<number>([start]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const { to, relation } of adj.get(cur) ?? []) {
      if (picked.has(to) || !byId.has(to)) continue;
      if (STORY.has(relation)) {
        picked.add(to);
        queue.push(to);
      } else if (LEAF.has(relation)) {
        picked.add(to);
      }
    }
  }

  const nodes = [...picked]
    .map((id) => byId.get(id)!)
    .filter((n) => kindOf(n) !== "cm" && kindOf(n) !== "music")
    .sort((a, b) => (a.date ?? Number.MAX_SAFE_INTEGER) - (b.date ?? Number.MAX_SAFE_INTEGER) || a.id - b.id)
    .slice(0, 30);

  // Материал Kodik для каждой части (параллельно, ответы кэшируются)
  const cards = await Promise.all(
    nodes.map((n) =>
      n.id === start
        ? Promise.resolve<AnimeCard | null>(card)
        : withCache(`kodik-by-shiki:${n.id}`, 360 * MINUTE, () =>
            search({ shikimori_id: n.id, limit: 5, with_material_data: 1 }).then((res) =>
              res.results[0] ? toCard(res.results[0]) : null,
            ),
          ).catch(() => null),
    ),
  );

  return nodes.map((n, i) => {
    const c = cards[i];
    return {
      id: c?.id ?? null,
      shikimoriId: n.id,
      title: c?.title || n.name,
      year: n.year ?? c?.year ?? undefined,
      kind: c?.kind ?? kindOf(n),
      poster: c?.poster ?? shikimoriPoster(n.id),
      current: n.id === start,
    };
  });
}

/**
 * Хронология для страницы тайтла. Без shikimori_id или при недоступном
 * Shikimori — прежний поиск по названию.
 */
export async function franchiseTimeline(card: AnimeCard): Promise<FranchiseEntry[]> {
  const graph = await byGraph(card).catch(() => null);
  if (graph && graph.length) return graph;
  const list = await franchiseByTitle(card).catch(() => [] as AnimeCard[]);
  return list.map((c) => ({
    id: c.id,
    shikimoriId: c.shikimoriId ?? 0,
    title: c.title,
    year: c.year,
    kind: c.kind,
    poster: c.poster,
    current: c.id === card.id,
  }));
}
