"use client";

/**
 * «Поделиться» в общем чате: меню скрепки (как в Telegram), выбор аниме
 * или своей подборки и карточки этих сообщений в ленте.
 *
 * Карточка — снимок на момент отправки: название, постер, год. Подборки
 * живут у автора в браузере, поэтому вместе с ними уезжает список тайтлов
 * (до 24), и собеседник видит их без доступа к чужому хранилищу.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Poster } from "@/components/Poster";
import { loadCollections, loadFavorites, type Collection } from "@/lib/collections";
import { titleMeta, useTitles } from "@/lib/titles";
import type { ChatShare, ChatShareTitle } from "@/lib/chat";
import type { AnimeCard } from "@/lib/types";

export type ShareMode = "anime" | "collection";

const KINDS: Record<string, string> = {
  tv: "Сериал",
  movie: "Фильм",
  ova: "OVA",
  ona: "ONA",
  special: "Спешл",
  tv_special: "Спешл",
  music: "Клип",
};

const Svg = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

const I = {
  film: "M4 5h16v14H4zM8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4",
  stack: "M4 7l8-4 8 4-8 4zM4 12l8 4 8-4M4 17l8 4 8-4",
  close: "M6 6l12 12M18 6 6 18",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  play: "M8 5.5v13l10.5-6.5z",
  chev: "M9 6l6 6-6 6",
  send: "M4.5 12 19 5.5 13.5 19l-2-5.5-7-1.5z",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
};

function plural(n: number, forms: [string, string, string]): string {
  const a = n % 10;
  const b = n % 100;
  return forms[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? 1 : 2];
}

const titles = (n: number) => `${n} ${plural(n, ["тайтл", "тайтла", "тайтлов"])}`;

/* ------------------------------ Меню «+» ------------------------------ */

export function AttachMenu({ onPick }: { onPick: (mode: ShareMode) => void }) {
  return (
    <div className="agc-pop agc-attach" role="menu" aria-label="Поделиться">
      <button type="button" role="menuitem" onClick={() => onPick("anime")}>
        <span className="agc-attach-ic is-anime"><Svg d={I.film} size={18} /></span>
        <span>
          <b>Аниме</b>
          <small>Карточка тайтла с кнопкой «Смотреть»</small>
        </span>
      </button>
      <button type="button" role="menuitem" onClick={() => onPick("collection")}>
        <span className="agc-attach-ic is-coll"><Svg d={I.stack} size={18} /></span>
        <span>
          <b>Подборку</b>
          <small>Ваш список тайтлов целиком</small>
        </span>
      </button>
    </div>
  );
}

/* ---------------------------- Мини-постер ----------------------------- */

function Thumb({ src, title, className = "" }: { src?: string; title: string; className?: string }) {
  return (
    <span className={`agc-thumb ${className}`}>
      <Poster src={src} alt="" title={title} sizes="96px" className="object-cover" />
    </span>
  );
}

/* --------------------------- Шторка выбора ---------------------------- */

interface SheetProps {
  mode: ShareMode;
  onClose: () => void;
  /** Отправка; строка — текст ошибки */
  onSend: (share: ChatShare) => Promise<string | null>;
}

interface PickCollection {
  key: string;
  name: string;
  ids: string[];
  pub: boolean;
  fav?: boolean;
}

function snapshot(ids: string[]): { items: ChatShareTitle[]; total: number } {
  const items: ChatShareTitle[] = [];
  for (const id of ids) {
    const meta = titleMeta(id);
    if (!meta || meta.manga) continue;
    items.push(meta.poster ? { id, title: meta.title, poster: meta.poster } : { id, title: meta.title });
    if (items.length >= 24) break;
  }
  return { items, total: ids.length };
}

export function ShareSheet({ mode, onClose, onSend }: SheetProps) {
  const known = useTitles();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AnimeCard[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Подборки и избранное читаются из браузера один раз при открытии шторки
  const [collections] = useState<PickCollection[]>(() => {
    const favs = loadFavorites();
    const own: PickCollection[] = loadCollections().map((item: Collection) => ({
      key: item.id,
      name: item.name,
      ids: item.animeIds,
      pub: item.pub !== false,
    }));
    return favs.length ? [{ key: "fav", name: "Избранное", ids: favs, pub: true, fav: true }, ...own] : own;
  });

  useEffect(() => {
    if (mode === "anime") window.setTimeout(() => inputRef.current?.focus(), 60);
  }, [mode]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Поиск с задержкой; состояние меняется только в колбэках таймера
  useEffect(() => {
    if (mode !== "anime") return;
    const q = query.trim();
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      if (q.length < 2) {
        setResults(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch(`/api/kodik/search?q=${encodeURIComponent(q)}&limit=12`, { signal: controller.signal });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { results?: AnimeCard[] };
        setResults(Array.isArray(data.results) ? data.results : []);
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, q.length < 2 ? 0 : 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [mode, query]);

  // Недавние тайтлы: последние запомненные, без манги
  const recent = useMemo(
    () =>
      Object.values(known)
        .filter((item) => !item.manga)
        .slice(-14)
        .reverse()
        .map((item) => ({ id: item.id, title: item.title, poster: item.poster, year: item.year })),
    [known],
  );

  const send = async (key: string, share: ChatShare) => {
    if (sending) return;
    setSending(key);
    setError("");
    const fail = await onSend(share);
    setSending("");
    if (fail) setError(fail);
    else onClose();
  };

  const sendAnime = (item: { id: string; title: string; poster?: string; year?: number; kind?: string }) =>
    void send(item.id, {
      type: "anime",
      anime: { id: item.id, title: item.title, poster: item.poster, year: item.year, kind: item.kind },
    });

  const sendCollection = (item: PickCollection) => {
    const { items, total } = snapshot(item.ids);
    if (!items.length) {
      setError("В этой подборке нет тайтлов, которые сайт уже видел у вас. Откройте любой из них и попробуйте снова.");
      return;
    }
    void send(item.key, { type: "collection", name: item.name, total, items });
  };

  const list = mode === "anime" ? (results ?? recent) : [];

  return (
    <div className="agc-sheet-wrap" role="presentation" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="agc-sheet" role="dialog" aria-modal="true" aria-label={mode === "anime" ? "Поделиться аниме" : "Поделиться подборкой"}>
        <i className="agc-sheet-grip" aria-hidden />
        <div className="agc-sheet-head">
          <span className={`agc-attach-ic ${mode === "anime" ? "is-anime" : "is-coll"}`}>
            <Svg d={mode === "anime" ? I.film : I.stack} size={17} />
          </span>
          <div>
            <b>{mode === "anime" ? "Поделиться аниме" : "Поделиться подборкой"}</b>
            <small>{mode === "anime" ? "Найдите тайтл или выберите из недавних" : "Карточка уйдёт в общий чат"}</small>
          </div>
          <button type="button" className="agc-sheet-x" onClick={onClose} aria-label="Закрыть">
            <Svg d={I.close} size={15} />
          </button>
        </div>

        {mode === "anime" && (
          <label className="agc-sheet-search">
            <Svg d={I.search} size={16} />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Название аниме…"
              maxLength={80}
              aria-label="Поиск аниме"
            />
            {loading && <span className="agc-spin" aria-hidden />}
          </label>
        )}

        {error && <p className="agc-sheet-err" role="alert">{error}</p>}

        <div className="agc-sheet-list">
          {mode === "anime" && (
            <>
              <p className="agc-sheet-cap">{results ? "Результаты поиска" : "Недавние"}</p>
              {list.length === 0 && (
                <p className="agc-sheet-empty">
                  {results ? "Ничего не нашлось — попробуйте другое название" : "Здесь появятся тайтлы, которые вы открывали. Пока — воспользуйтесь поиском."}
                </p>
              )}
              {list.map((item) => {
                const meta = item as AnimeCard & { year?: number };
                const sub = [meta.year, meta.kind ? KINDS[meta.kind] ?? null : null].filter(Boolean).join(" · ");
                return (
                  <button key={item.id} type="button" className={`agc-pick${sending === item.id ? " is-busy" : ""}`} disabled={!!sending} onClick={() => sendAnime(meta)}>
                    <Thumb src={item.poster} title={item.title} />
                    <span className="agc-pick-txt">
                      <b>{item.title}</b>
                      {sub && <small>{sub}</small>}
                    </span>
                    <span className="agc-pick-go" aria-hidden>{sending === item.id ? <span className="agc-spin" /> : <Svg d={I.send} size={15} />}</span>
                  </button>
                );
              })}
            </>
          )}

          {mode === "collection" && (
            <>
              {collections.length === 0 && (
                <p className="agc-sheet-empty">
                  У вас пока нет подборок. Добавьте тайтл в подборку кнопкой «В подборки» на странице аниме — и сможете ей поделиться.
                </p>
              )}
              {collections.map((item) => {
                const covers = item.ids.map((id) => titleMeta(id)).filter((meta) => meta && !meta.manga).slice(0, 3);
                return (
                  <button key={item.key} type="button" className={`agc-pick is-coll${sending === item.key ? " is-busy" : ""}`} disabled={!!sending} onClick={() => sendCollection(item)}>
                    <span className="agc-stack" aria-hidden>
                      {[0, 1, 2].map((index) => {
                        const meta = covers[index];
                        return meta ? <Thumb key={index} src={meta.poster} title={meta.title} className={`n${index}`} /> : <span key={index} className={`agc-thumb is-blank n${index}`} />;
                      })}
                    </span>
                    <span className="agc-pick-txt">
                      <b>
                        {item.fav && <Svg d={I.heart} size={13} />}
                        {item.name}
                      </b>
                      <small>
                        {titles(item.ids.length)}
                        {!item.pub && (
                          <>
                            {" · "}
                            <Svg d={I.lock} size={11} /> приватная
                          </>
                        )}
                      </small>
                    </span>
                    <span className="agc-pick-go" aria-hidden>{sending === item.key ? <span className="agc-spin" /> : <Svg d={I.send} size={15} />}</span>
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------- Карточки в ленте --------------------------- */

export function ShareCard({ share, onOpen }: { share: ChatShare; onOpen: (share: ChatShare) => void }) {
  if (share.type === "anime") {
    const { anime } = share;
    const sub = [anime.year, anime.kind ? KINDS[anime.kind] ?? null : null].filter(Boolean).join(" · ");
    return (
      <div className="agc-card is-anime">
        <Link href={`/title/${encodeURIComponent(anime.id)}`} className="agc-card-po" aria-label={anime.title}>
          <Poster src={anime.poster} alt="" title={anime.title} sizes="120px" className="object-cover" />
        </Link>
        <div className="agc-card-body">
          <span className="agc-card-tag"><Svg d={I.film} size={11} /> Аниме</span>
          <b className="agc-card-title">{anime.title}</b>
          {sub && <small className="agc-card-sub">{sub}</small>}
          <Link href={`/title/${encodeURIComponent(anime.id)}`} className="agc-card-btn">
            <Svg d={I.play} size={12} /> Смотреть
          </Link>
        </div>
      </div>
    );
  }
  const covers = share.items.slice(0, 4);
  return (
    <div className="agc-card is-coll">
      <button type="button" className="agc-card-grid" onClick={() => onOpen(share)} aria-label={`Открыть подборку «${share.name}»`}>
        {[0, 1, 2, 3].map((index) => {
          const item = covers[index];
          return (
            <span key={index} className="agc-card-cell">
              {item ? <Poster src={item.poster} alt="" title={item.title} sizes="80px" className="object-cover" /> : null}
            </span>
          );
        })}
        {share.total > 4 && <em>+{share.total - 4}</em>}
      </button>
      <div className="agc-card-body">
        <span className="agc-card-tag is-coll"><Svg d={I.stack} size={11} /> Подборка</span>
        <b className="agc-card-title">{share.name}</b>
        <small className="agc-card-sub">{titles(share.total)}</small>
        <button type="button" className="agc-card-btn" onClick={() => onOpen(share)}>
          Открыть <Svg d={I.chev} size={12} />
        </button>
      </div>
    </div>
  );
}

/* ------------------------ Просмотр подборки ---------------------------- */

export function CollectionView({ share, author, onClose }: { share: Extract<ChatShare, { type: "collection" }>; author: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const hidden = share.total - share.items.length;
  return (
    <div className="agc-sheet-wrap" role="presentation" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="agc-sheet" role="dialog" aria-modal="true" aria-label={`Подборка «${share.name}»`}>
        <i className="agc-sheet-grip" aria-hidden />
        <div className="agc-sheet-head">
          <span className="agc-attach-ic is-coll"><Svg d={I.stack} size={17} /></span>
          <div>
            <b>{share.name}</b>
            <small>
              {titles(share.total)} · от {author}
            </small>
          </div>
          <button type="button" className="agc-sheet-x" onClick={onClose} aria-label="Закрыть">
            <Svg d={I.close} size={15} />
          </button>
        </div>
        <div className="agc-sheet-list is-grid">
          {share.items.map((item) => (
            <Link key={item.id} href={`/title/${encodeURIComponent(item.id)}`} className="agc-tile" onClick={onClose}>
              <span className="agc-tile-po">
                <Poster src={item.poster} alt="" title={item.title} sizes="120px" className="object-cover" />
              </span>
              <b>{item.title}</b>
            </Link>
          ))}
        </div>
        {hidden > 0 && <p className="agc-sheet-foot">И ещё {titles(hidden)} — в подборке автора</p>}
      </div>
    </div>
  );
}
