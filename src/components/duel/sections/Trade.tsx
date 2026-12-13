"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { act, useCards, view, type InvCard } from "@/lib/cards/client";
import { useAccount } from "@/lib/use-account";
import { GameCard } from "../../cards/GameCard";
import { toast, useBusy } from "../../cards/common";
import { Ico } from "../../cards/icons";
import { SecShell, freeCard, rankOf, type SecId } from "./Shell";

interface Trade {
  id: number;
  fromNick: string;
  toNick: string;
  give: InvCard[];
  want: InvCard[];
  note: string;
  status: string;
  createdAt: number;
}
interface Trades {
  incoming: Trade[];
  outgoing: Trade[];
  history: Trade[];
}
const STATUS: Record<string, string> = { accepted: "Принят", declined: "Отклонён", cancelled: "Отменён", pending: "Ожидает" };
const MAX = 6;

export function TradePage({ onBack, onNav }: { onBack: () => void; onNav: (id: SecId) => void }) {
  const { state: s } = useCards();
  const me = useAccount()?.nickname ?? "Вы";
  const [tab, setTab] = useState<"new" | "in" | "out" | "history">("new");
  const [data, setData] = useState<Trades | null>(null);
  const [nick, setNick] = useState("");
  const [them, setThem] = useState<{ nick: string; cards: InvCard[] } | null>(null);
  const [give, setGive] = useState<number[]>([]);
  const [want, setWant] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const [busy, run] = useBusy();
  const load = useCallback(async () => {
    const r = await view<Trades>("trades");
    if (r.ok) setData(r.data);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load, s?.inventory.length]);

  const mine = useMemo(() => (s?.inventory ?? []).filter(freeCard).sort((a, b) => rankOf(b) - rankOf(a)), [s]);
  const toggle = (list: number[], set: (x: number[]) => void, id: number) => set(list.includes(id) ? list.filter((x) => x !== id) : list.length < MAX ? [...list, id] : list);

  const find = () =>
    run(async () => {
      if (!nick.trim()) return;
      const r = await view<{ nickname: string; cards: InvCard[] }>("user", `&nick=${encodeURIComponent(nick.trim())}`);
      if (!r.ok) return toast(r.error, true);
      setThem({ nick: r.data.nickname, cards: r.data.cards });
      setWant([]);
    });
  const send = () =>
    run(async () => {
      if (!them) return;
      const r = await act("trade", { to: them.nick, give, want, note });
      if (!r.ok) return toast(r.error, true);
      toast(want.length ? "Предложение отправлено" : "Подарок отправлен");
      setGive([]);
      setWant([]);
      setNote("");
      setTab("out");
      void load();
    });

  const counts = { in: data?.incoming.length ?? 0, out: data?.outgoing.length ?? 0 };

  const side = (title: string, who: string, cards: InvCard[], sel: number[], onPick: (id: number) => void, empty: string) => (
    <div className="tr-side">
      <div className="tr-side-h">
        <span className="tr-ava">{who.slice(0, 1).toUpperCase()}</span>
        <div>
          <small>{title}</small>
          <b>{who}</b>
        </div>
        <em>
          {sel.length} / {MAX}
        </em>
      </div>
      <div className="tr-slots">
        {Array.from({ length: MAX }).map((_, i) => {
          const c = cards.find((x) => x.id === sel[i]);
          return (
            <div key={i} className={`tr-slot${c ? " full" : ""}`}>
              {c ? (
                <button type="button" onClick={() => onPick(c.id)}>
                  <GameCard cardId={c.cardId} foil={c.foil} level={c.level} stats={false} sizes="110px" />
                </button>
              ) : (
                <i />
              )}
            </div>
          );
        })}
      </div>
      <div className="tr-pool">
        {cards.length === 0 ? <p className="sx-empty">{empty}</p> : null}
        {cards.map((c) => (
          <button key={c.id} type="button" className={`sx-cell${sel.includes(c.id) ? " sel" : ""}`} onClick={() => onPick(c.id)}>
            <GameCard cardId={c.cardId} foil={c.foil} level={c.level} stats={false} sizes="90px" />
          </button>
        ))}
      </div>
    </div>
  );

  const offer = (t: Trade, kind: "in" | "out" | "history") => (
    <article key={t.id} className={`tr-offer ${kind} st-${t.status}`}>
      <div className="tr-offer-h">
        <b>
          {t.fromNick} <Ico name="swap" size={14} /> {t.toNick}
        </b>
        <em>{kind === "history" ? STATUS[t.status] : new Date(t.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}</em>
      </div>
      <div className="tr-offer-row">
        <div>
          <small>{kind === "in" ? "Вам отдают" : "Отдаёт " + t.fromNick}</small>
          <div className="tr-mini">
            {t.give.length ? t.give.map((c) => <GameCard key={c.id} cardId={c.cardId} foil={c.foil} stats={false} sizes="80px" />) : <span>—</span>}
          </div>
        </div>
        <i className="tr-arrow">
          <Ico name="swap" size={20} />
        </i>
        <div>
          <small>{kind === "in" ? "Просят у вас" : "Просит"}</small>
          <div className="tr-mini">
            {t.want.length ? t.want.map((c) => <GameCard key={c.id} cardId={c.cardId} foil={c.foil} stats={false} sizes="80px" />) : <span className="tr-gift">Подарок</span>}
          </div>
        </div>
      </div>
      {t.note ? <p className="tr-note">«{t.note}»</p> : null}
      {kind === "in" ? (
        <div className="tr-btns">
          <button type="button" className="sx-btn" disabled={busy} onClick={() => void run(async () => { const r = await act("trade-respond", { id: t.id, accept: true }); toast(r.ok ? "Обмен совершён" : r.error, !r.ok); void load(); })}>
            Принять
          </button>
          <button type="button" className="sx-btn ghost" disabled={busy} onClick={() => void run(async () => { const r = await act("trade-respond", { id: t.id, accept: false }); toast(r.ok ? "Отклонено" : r.error, !r.ok); void load(); })}>
            Отклонить
          </button>
        </div>
      ) : kind === "out" ? (
        <div className="tr-btns">
          <button type="button" className="sx-btn ghost" disabled={busy} onClick={() => void run(async () => { const r = await act("trade-cancel", { id: t.id }); toast(r.ok ? "Отменено" : r.error, !r.ok); void load(); })}>
            Отменить
          </button>
        </div>
      ) : null}
    </article>
  );

  return (
    <SecShell
      id="trade"
      kicker="Между игроками"
      title="Обмен"
      onBack={onBack}
      onNav={onNav}
      aside={
        <div className="sx-seg">
          {(
            [
              ["new", "Новый обмен"],
              ["in", `Входящие${counts.in ? ` · ${counts.in}` : ""}`],
              ["out", `Отправленные${counts.out ? ` · ${counts.out}` : ""}`],
              ["history", "История"],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" className={tab === v ? "on" : ""} onClick={() => setTab(v)}>
              {l}
            </button>
          ))}
        </div>
      }
    >
      {tab === "new" ? (
        <div className="gx-tr">
          {side("Вы отдаёте", me, mine, give, (id) => toggle(give, setGive, id), "Нет свободных карт")}
          <div className="tr-mid">
            <div className="tr-swap">
              <Ico name="swap" size={34} />
            </div>
            <p>
              Отдаёте: {give.length} <Ico name="right" size={14} /> Просите: {want.length || "ничего"}
            </p>
            <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 140))} placeholder="Сообщение игроку (необязательно)" />
            <button type="button" className="sx-btn big" disabled={busy || !them || (!give.length && !want.length)} onClick={() => void send()}>
              {want.length ? "Предложить обмен" : "Подарить"}
            </button>
            <small>Отданные карты замораживаются, пока игрок не ответит</small>
          </div>
          {them ? (
            side("Вы просите", them.nick, them.cards, want, (id) => toggle(want, setWant, id), "У игрока нет свободных карт")
          ) : (
            <div className="tr-side tr-find">
              <Ico name="user" size={44} />
              <b>С кем меняемся?</b>
              <p>Введите ник игрока — откроется его коллекция. Оставьте правую сторону пустой, чтобы просто подарить карты.</p>
              <div className="tr-find-row">
                <label className="sx-search">
                  <Ico name="search" size={16} />
                  <input value={nick} onChange={(e) => setNick(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void find()} placeholder="Ник игрока" />
                </label>
                <button type="button" className="sx-btn" disabled={busy || !nick.trim()} onClick={() => void find()}>
                  Найти
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="tr-list">
          {(() => {
            const list = tab === "in" ? data?.incoming : tab === "out" ? data?.outgoing : data?.history;
            if (!data) return <p className="sx-empty">Загружаем…</p>;
            if (!list?.length)
              return (
                <div className="au-empty">
                  <Ico name="swap" size={40} />
                  <b>{tab === "in" ? "Входящих предложений нет" : tab === "out" ? "Вы ничего не предлагали" : "Обменов ещё не было"}</b>
                  <button type="button" className="sx-btn" onClick={() => setTab("new")}>
                    Начать обмен
                  </button>
                </div>
              );
            return list.map((t) => offer(t, tab));
          })()}
        </div>
      )}
    </SecShell>
  );
}
