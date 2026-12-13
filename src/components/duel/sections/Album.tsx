"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { CATALOG, cardDef } from "@/lib/cards/catalog";
import { CLASSES, DUST_VALUE, RANKS } from "@/lib/cards/config";
import { act, useCards } from "@/lib/cards/client";
import { GameCard } from "../../cards/GameCard";
import { toast, useBusy } from "../../cards/common";
import { Cur, Ico } from "../../cards/icons";
import { SecShell, type SecId } from "./Shell";

export function AlbumPage({ onBack, onNav }: { onBack: () => void; onNav: (id: SecId) => void }) {
  const { state: s } = useCards();
  const [q, setQ] = useState("");
  const [rank, setRank] = useState<number | null>(null);
  const [own, setOwn] = useState<"all" | "mine" | "no">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, run] = useBusy();
  const inv = useMemo(() => s?.inventory ?? [], [s]);
  const hidden = useMemo(() => new Set(s?.hidden ?? []), [s]);
  const byId = useMemo(() => {
    const m = new Map<string, typeof inv>();
    inv.forEach((c) => m.set(c.cardId, [...(m.get(c.cardId) ?? []), c]));
    return m;
  }, [inv]);
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return CATALOG.filter((c) => !hidden.has(c.id) || byId.has(c.id))
      .filter((c) => (rank === null || c.rank === rank) && (own === "all" || (own === "mine") === byId.has(c.id)) && (!ql || `${c.name} ${c.series}`.toLowerCase().includes(ql)))
      .sort((a, b) => Number(byId.has(b.id)) - Number(byId.has(a.id)) || b.rank - a.rank);
  }, [q, rank, own, byId, hidden]);
  const total = CATALOG.length - hidden.size;
  const perRank = RANKS.map((r) => ({ r, have: CATALOG.filter((c) => c.rank === r.id && byId.has(c.id)).length, all: CATALOG.filter((c) => c.rank === r.id && !hidden.has(c.id)).length }));
  const def = open ? cardDef(open) : null;
  const copies = open ? byId.get(open) ?? [] : [];
  const best = copies.slice().sort((a, b) => Number(b.foil) - Number(a.foil) || b.level - a.level)[0];

  return (
    <SecShell id="collection" kicker="Коллекция" title="Альбом героев" onBack={onBack} onNav={onNav}>
      <div className="gx-al">
        <div className="al-top">
          <div className="al-count">
            <b>{byId.size}</b>
            <span>/ {total}</span>
            <small>героев собрано · {Math.round((byId.size / Math.max(1, total)) * 100)}%</small>
          </div>
          <div className="al-ranks">
            {perRank.map(({ r, have, all }) => (
              <button key={r.id} type="button" className={rank === r.id ? "on" : ""} onClick={() => setRank(rank === r.id ? null : r.id)} style={{ "--rc": r.color, "--p": `${(have / Math.max(1, all)) * 100}%` } as CSSProperties}>
                <b>{r.short}</b>
                <span>
                  {have}/{all}
                </span>
                <i />
              </button>
            ))}
          </div>
          <label className="sx-search wide">
            <Ico name="search" size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя или аниме" />
          </label>
          <div className="sx-seg">
            {(
              [
                ["all", "Все"],
                ["mine", "Мои"],
                ["no", "Нет у меня"],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" className={own === v ? "on" : ""} onClick={() => setOwn(v)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="al-grid">
          {list.slice(0, 240).map((c) => {
            const mine = byId.get(c.id);
            return (
              <button key={c.id} type="button" className={`al-cell${mine ? "" : " no"}`} onClick={() => setOpen(c.id)}>
                <GameCard cardId={c.id} stats={false} sizes="160px" count={mine && mine.length > 1 ? mine.length : undefined} foil={mine?.some((x) => x.foil)} />
                <b>{c.name}</b>
                <small style={{ color: mine ? RANKS[c.rank].color : undefined }}>{mine ? RANKS[c.rank].name : "Не найден"}</small>
              </button>
            );
          })}
        </div>
      </div>
      {def ? (
        <div className="al-view" onClick={() => setOpen(null)}>
          <div className="al-view-in" onClick={(e) => e.stopPropagation()} style={{ "--rc": RANKS[def.rank].color } as CSSProperties}>
            <div className="al-view-card">
              <GameCard cardId={def.id} foil={best?.foil} level={best?.level} evo={best?.evo} live sizes="360px" />
            </div>
            <div className="al-view-info">
              <small>
                {RANKS[def.rank].name} · {CLASSES[def.cls].name}
              </small>
              <h2>{def.name}</h2>
              <p>{def.series}</p>
              <div className="al-stats">
                <span>
                  <Ico name="sword" size={16} />
                  <b>{def.atk}</b>
                  <small>Атака</small>
                </span>
                <span>
                  <Ico name="shield" size={16} />
                  <b>{def.def}</b>
                  <small>Защита</small>
                </span>
                <span>
                  <Ico name="heart" size={16} />
                  <b>{def.hp}</b>
                  <small>Здоровье</small>
                </span>
              </div>
              {copies.length ? (
                <>
                  <p className="sx-k">Ваши копии · {copies.length}</p>
                  <div className="al-copies">
                    {copies.map((c) => (
                      <div key={c.id} className="al-copy">
                        <span>
                          {c.foil ? "Анимированная" : "Обычная"} · ур. {c.level}
                          {c.evo ? ` · пробуждение ${c.evo}` : ""}
                          {c.listed ? " · на аукционе" : ""}
                        </span>
                        <button type="button" className="sx-mini" disabled={busy || c.listed} onClick={() => void run(async () => { const r = await act("lock", { id: c.id }); if (!r.ok) toast(r.error, true); })}>
                          <Ico name="lock" size={13} /> {c.locked ? "Снять замок" : "Замок"}
                        </button>
                        <button
                          type="button"
                          className="sx-mini red"
                          disabled={busy || c.locked || c.listed}
                          onClick={() => void run(async () => { const r = await act<{ dust: number }>("dust", { ids: [c.id] }); if (r.ok) toast(`+${r.result.dust} пыли`); else toast(r.error, true); })}
                        >
                          <Cur k="dust" size={13} /> ~{Math.round(DUST_VALUE[def.rank] * (c.foil ? 2.5 : 1) * (1 + (c.level - 1) * 0.15))}
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="al-miss">Этого героя пока нет. Он выпадает из паков, а ещё его можно купить на аукционе.</p>
              )}
              <button type="button" className="sx-btn ghost" onClick={() => setOpen(null)}>
                Закрыть
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </SecShell>
  );
}
