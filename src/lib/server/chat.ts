/**
 * Общий чат сайта: одна настоящая лента на всех игроков, без ботов.
 */

import { looksOf, NO_LOOK } from "./looks";
import { num, str, type Database } from "./sqlite";

export type ChatResult<T> = { ok: true; value: T } | { ok: false; error: string; code: string };

function fail<T>(error: string, code: string): ChatResult<T> {
  return { ok: false, error, code };
}

export interface ChatMessageRow {
  id: number;
  userId: number;
  nickname: string;
  tagId: string;
  body: string;
  createdAt: number;
  /** Адрес аватара автора или пустая строка */
  avatar?: string;
  /** Рамка аватара из каталога косметики */
  frameId?: string;
  /** id сообщения, на которое это — ответ (0 — не ответ) */
  replyTo: number;
  kind: ChatKind;
  /** Карточка аниме или подборки (только для kind = anime / collection) */
  share?: ChatShare | null;
  audioMs: number;
  /** Пики голосовой дорожки: строка цифр 0–9 */
  wave: string;
  editedAt: number;
  deleted: boolean;
  /** Цитата исходного сообщения (подставляется в `decorate`) */
  reply?: { id: number; nickname: string; text: string; kind: ChatKind; deleted: boolean } | null;
  reactions?: ChatReaction[];
}

export type ChatKind = "text" | "voice" | "anime" | "collection";

export interface ChatShareTitle {
  id: string;
  title: string;
  poster?: string;
}

export type ChatShare =
  | { type: "anime"; anime: ChatShareTitle & { year?: number; kind?: string } }
  | { type: "collection"; name: string; total: number; items: ChatShareTitle[] };

export interface ChatReaction {
  emoji: string;
  count: number;
  mine: boolean;
}

/** Набор реакций — только он принимается сервером */
export const CHAT_EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🔥", "👏", "🎉", "😍", "💀", "🙏", "👀"] as const;
export const VOICE_MAX_MS = 60_000;
export const VOICE_MAX_BYTES = 400_000;
export const EDIT_WINDOW_MS = 15 * 60_000;
const VOICE_MIMES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac"];

const MAX_BODY = 300;
const SHARE_ITEMS_MAX = 24;
const SHARE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
/** Постеры только с тех CDN, что разрешены для картинок сайта (next.config) */
const POSTER_HOSTS = new Set([
  "shikimori.io",
  "www.shikimori.one",
  "shikimori.one",
  "st.kp.yandex.net",
  "i.kodikres.com",
  "kodik-res.com",
  "anilibria.top",
  "cdn.anilibria.top",
]);

const KINDS: readonly string[] = ["text", "voice", "anime", "collection"];
const kindOf = (value: unknown): ChatKind => (KINDS.includes(String(value)) ? (String(value) as ChatKind) : "text");

/** Однострочный текст без управляющих символов */
function plain(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function posterUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value || value.length > 500) return undefined;
  if (value.startsWith("/") && !value.startsWith("//")) return /^\/[\w\-./%]+$/.test(value) ? value : undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !POSTER_HOSTS.has(url.hostname) || url.username || url.password) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function shareTitle(value: unknown): ChatShareTitle | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const id = typeof source.id === "string" && SHARE_ID_RE.test(source.id) ? source.id : "";
  const title = plain(source.title, 120);
  if (!id || !title) return null;
  const poster = posterUrl(source.poster);
  return poster ? { id, title, poster } : { id, title };
}

/** Проверка карточки из браузера: только известные поля, длины, CDN постеров */
export function cleanShare(value: unknown): ChatShare | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  if (source.type === "anime") {
    const base = shareTitle(source.anime);
    if (!base) return null;
    const raw = (source.anime ?? {}) as Record<string, unknown>;
    const year = Math.trunc(Number(raw.year));
    const kind = typeof raw.kind === "string" && /^[a-z_]{2,16}$/.test(raw.kind) ? raw.kind : undefined;
    return {
      type: "anime",
      anime: { ...base, ...(year >= 1917 && year <= 2100 ? { year } : {}), ...(kind ? { kind } : {}) },
    };
  }
  if (source.type === "collection") {
    const name = plain(source.name, 48);
    const list = Array.isArray(source.items) ? source.items : [];
    const seen = new Set<string>();
    const items: ChatShareTitle[] = [];
    for (const entry of list) {
      const item = shareTitle(entry);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
      if (items.length >= SHARE_ITEMS_MAX) break;
    }
    if (!name || !items.length) return null;
    const totalRaw = Math.trunc(Number(source.total));
    const total = Math.min(Math.max(Number.isFinite(totalRaw) ? totalRaw : 0, items.length), 1000);
    return { type: "collection", name, total, items };
  }
  return null;
}

function parseShare(raw: string): ChatShare | null {
  if (!raw) return null;
  try {
    return cleanShare(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Текст-подпись карточки: для цитат, уведомлений и старых клиентов */
function shareLabel(share: ChatShare): string {
  return share.type === "anime" ? `🎬 ${share.anime.title}` : `📚 Подборка «${share.name}»`;
}
const TAG_ID_RE = /^[A-Za-z0-9_-]{0,40}$/;

export function addChatMessage(
  db: Database,
  userId: number,
  nickname: string,
  input: { body: string; tagId?: string; replyTo?: number },
  now = Date.now(),
): ChatResult<ChatMessageRow> {
  const body = input.body.trim();
  if (!body) return fail("Напишите сообщение", "invalid");
  if (body.length > MAX_BODY) return fail(`Сообщение — не длиннее ${MAX_BODY} символов`, "invalid");
  const tagId = input.tagId && TAG_ID_RE.test(input.tagId) ? input.tagId : "";

  // Защита от спама: не чаще 10 сообщений в минуту
  const recent = num(
    db.prepare("SELECT COUNT(*) AS c FROM chat_messages WHERE user_id = ? AND created_at > ?").get(userId, now - 60_000)?.c,
  );
  if (recent >= 10) return fail("Слишком часто — подождите немного", "rate_limit");

  const replyTo = validReply(db, input.replyTo);
  const info = db
    .prepare("INSERT INTO chat_messages (user_id, nickname, tag_id, body, created_at, reply_to) VALUES (?, ?, ?, ?, ?, ?)")
    .run(userId, nickname, tagId, body, now, replyTo);
  return {
    ok: true,
    value: blankRow({ id: num(info.lastInsertRowid), userId, nickname, tagId, body, createdAt: now, replyTo }),
  };
}

function blankRow(row: Pick<ChatMessageRow, "id" | "userId" | "nickname" | "tagId" | "body" | "createdAt"> & Partial<ChatMessageRow>): ChatMessageRow {
  return { replyTo: 0, kind: "text", audioMs: 0, wave: "", editedAt: 0, deleted: false, ...row };
}

/** Карточка «аниме» или «подборка»; лимит частоты общий с текстом */
export function addShareMessage(
  db: Database,
  userId: number,
  nickname: string,
  input: { share: unknown; tagId?: string; replyTo?: number },
  now = Date.now(),
): ChatResult<ChatMessageRow> {
  const share = cleanShare(input.share);
  if (!share) return fail("Не удалось прочитать карточку", "invalid");
  const tagId = input.tagId && TAG_ID_RE.test(input.tagId) ? input.tagId : "";
  const recent = num(
    db.prepare("SELECT COUNT(*) AS c FROM chat_messages WHERE user_id = ? AND created_at > ?").get(userId, now - 60_000)?.c,
  );
  if (recent >= 10) return fail("Слишком часто — подождите немного", "rate_limit");
  const replyTo = validReply(db, input.replyTo);
  const body = shareLabel(share).slice(0, MAX_BODY);
  const info = db
    .prepare(
      "INSERT INTO chat_messages (user_id, nickname, tag_id, body, created_at, reply_to, kind, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(userId, nickname, tagId, body, now, replyTo, share.type, JSON.stringify(share));
  return {
    ok: true,
    value: blankRow({ id: num(info.lastInsertRowid), userId, nickname, tagId, body, createdAt: now, replyTo, kind: share.type, share }),
  };
}

/** Ответить можно только на существующее сообщение */
function validReply(db: Database, id: unknown): number {
  const n = Math.trunc(Number(id));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return db.prepare("SELECT id FROM chat_messages WHERE id = ?").get(n) ? n : 0;
}

/** Голосовое сообщение: длительность ≤ 60 с, файл ≤ 400 КБ, лимит общий с текстом */
export function addVoiceMessage(
  db: Database,
  userId: number,
  nickname: string,
  input: { data: Uint8Array; mime: string; ms: number; wave?: string; tagId?: string; replyTo?: number },
  now = Date.now(),
): ChatResult<ChatMessageRow> {
  const mime = input.mime.split(";")[0].trim().toLowerCase();
  if (!VOICE_MIMES.includes(mime)) return fail("Формат записи не поддерживается", "invalid");
  if (!input.data.byteLength) return fail("Пустая запись", "invalid");
  if (input.data.byteLength > VOICE_MAX_BYTES) return fail("Запись слишком большая", "invalid");
  const ms = Math.round(input.ms);
  if (!Number.isFinite(ms) || ms < 500) return fail("Слишком короткая запись", "invalid");
  if (ms > VOICE_MAX_MS + 1500) return fail("Голосовое — не длиннее минуты", "invalid");
  const wave = /^[0-9]{8,64}$/.test(input.wave ?? "") ? (input.wave as string) : "";
  const tagId = input.tagId && TAG_ID_RE.test(input.tagId) ? input.tagId : "";
  const recent = num(
    db.prepare("SELECT COUNT(*) AS c FROM chat_messages WHERE user_id = ? AND created_at > ?").get(userId, now - 60_000)?.c,
  );
  if (recent >= 10) return fail("Слишком часто — подождите немного", "rate_limit");

  const replyTo = validReply(db, input.replyTo);
  const info = db
    .prepare(
      "INSERT INTO chat_messages (user_id, nickname, tag_id, body, created_at, reply_to, kind, audio_ms, wave) VALUES (?, ?, ?, '', ?, ?, 'voice', ?, ?)",
    )
    .run(userId, nickname, tagId, now, replyTo, Math.min(ms, VOICE_MAX_MS), wave);
  const id = num(info.lastInsertRowid);
  db.prepare("INSERT INTO chat_audio (message_id, mime, data) VALUES (?, ?, ?)").run(id, mime, input.data);
  return {
    ok: true,
    value: blankRow({ id, userId, nickname, tagId, body: "", createdAt: now, replyTo, kind: "voice", audioMs: Math.min(ms, VOICE_MAX_MS), wave }),
  };
}

export function chatAudio(db: Database, id: number): { mime: string; data: Uint8Array } | null {
  const row = db
    .prepare(
      "SELECT a.mime, a.data FROM chat_audio a JOIN chat_messages m ON m.id = a.message_id WHERE a.message_id = ? AND m.deleted_at = 0",
    )
    .get(id);
  if (!row || !(row.data instanceof Uint8Array)) return null;
  return { mime: str(row.mime), data: row.data };
}

/** Правка своего текстового сообщения в течение 15 минут */
export function editChatMessage(db: Database, userId: number, id: number, bodyRaw: string, now = Date.now()): ChatResult<true> {
  const row = db.prepare("SELECT user_id, kind, created_at, deleted_at FROM chat_messages WHERE id = ?").get(id);
  if (!row || num(row.deleted_at)) return fail("Сообщение не найдено", "not_found");
  if (num(row.user_id) !== userId) return fail("Это чужое сообщение", "forbidden");
  if (str(row.kind) !== "text") return fail(str(row.kind) === "voice" ? "Голосовое изменить нельзя" : "Карточку изменить нельзя", "invalid");
  if (now - num(row.created_at) > EDIT_WINDOW_MS) return fail("Править можно в течение 15 минут", "expired");
  const body = bodyRaw.trim();
  if (!body) return fail("Напишите сообщение", "invalid");
  if (body.length > MAX_BODY) return fail(`Сообщение — не длиннее ${MAX_BODY} символов`, "invalid");
  db.prepare("UPDATE chat_messages SET body = ?, edited_at = ? WHERE id = ?").run(body, now, id);
  return { ok: true, value: true };
}

/** Удаление: автор или администратор. Запись остаётся «следом», аудио стирается. */
export function deleteChatMessage(db: Database, userId: number, isAdminUser: boolean, id: number, now = Date.now()): ChatResult<true> {
  const row = db.prepare("SELECT user_id, deleted_at FROM chat_messages WHERE id = ?").get(id);
  if (!row || num(row.deleted_at)) return fail("Сообщение не найдено", "not_found");
  if (num(row.user_id) !== userId && !isAdminUser) return fail("Это чужое сообщение", "forbidden");
  db.prepare("UPDATE chat_messages SET deleted_at = ?, body = '', payload = '' WHERE id = ?").run(now, id);
  db.prepare("DELETE FROM chat_audio WHERE message_id = ?").run(id);
  db.prepare("DELETE FROM chat_reactions WHERE message_id = ?").run(id);
  return { ok: true, value: true };
}

/** Переключает реакцию игрока; не больше 3 разных реакций на одно сообщение */
export function toggleChatReaction(db: Database, userId: number, id: number, emoji: string, now = Date.now()): ChatResult<boolean> {
  if (!(CHAT_EMOJI as readonly string[]).includes(emoji)) return fail("Такой реакции нет", "invalid");
  const msg = db.prepare("SELECT deleted_at FROM chat_messages WHERE id = ?").get(id);
  if (!msg || num(msg.deleted_at)) return fail("Сообщение не найдено", "not_found");
  const had = db.prepare("SELECT 1 AS x FROM chat_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?").get(id, userId, emoji);
  if (had) {
    db.prepare("DELETE FROM chat_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?").run(id, userId, emoji);
    return { ok: true, value: false };
  }
  const mine = num(db.prepare("SELECT COUNT(*) AS c FROM chat_reactions WHERE message_id = ? AND user_id = ?").get(id, userId)?.c);
  if (mine >= 3) return fail("Не больше трёх реакций на сообщение", "limit");
  const burst = num(db.prepare("SELECT COUNT(*) AS c FROM chat_reactions WHERE user_id = ? AND created_at > ?").get(userId, now - 60_000)?.c);
  if (burst >= 40) return fail("Слишком часто — подождите немного", "rate_limit");
  db.prepare("INSERT INTO chat_reactions (message_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?)").run(id, userId, emoji, now);
  return { ok: true, value: true };
}

/** Последние сообщения (по возрастанию id); afterId — только то, что новее */
export function listChatMessages(db: Database, limit = 60, afterId = 0): ChatMessageRow[] {
  const rows = afterId
    ? db
        .prepare("SELECT * FROM chat_messages WHERE id > ? ORDER BY id ASC LIMIT ?")
        .all(afterId, Math.min(Math.max(limit, 1), 200))
    : db
        .prepare("SELECT * FROM chat_messages ORDER BY id DESC LIMIT ?")
        .all(Math.min(Math.max(limit, 1), 200))
        .reverse();
  return rows.map((row) => ({
    id: num(row.id),
    userId: num(row.user_id),
    nickname: str(row.nickname),
    tagId: str(row.tag_id),
    body: str(row.deleted_at ? "" : row.body),
    createdAt: num(row.created_at),
    replyTo: num(row.reply_to),
    kind: kindOf(row.kind),
    share: !num(row.deleted_at) && (str(row.kind) === "anime" || str(row.kind) === "collection") ? parseShare(str(row.payload)) : null,
    audioMs: num(row.audio_ms),
    wave: str(row.wave),
    editedAt: num(row.edited_at),
    deleted: num(row.deleted_at) > 0,
  }));
}

function reactionsFor(db: Database, ids: number[], viewerId: number): Map<number, ChatReaction[]> {
  const out = new Map<number, ChatReaction[]>();
  if (!ids.length) return out;
  const marks = ids.map(() => "?").join(",");
  const rows = db
    .prepare(`SELECT message_id, emoji, user_id FROM chat_reactions WHERE message_id IN (${marks}) ORDER BY created_at ASC`)
    .all(...ids);
  for (const row of rows) {
    const id = num(row.message_id);
    const list = out.get(id) ?? [];
    const emoji = str(row.emoji);
    let entry = list.find((item) => item.emoji === emoji);
    if (!entry) {
      entry = { emoji, count: 0, mine: false };
      list.push(entry);
    }
    entry.count += 1;
    if (num(row.user_id) === viewerId) entry.mine = true;
    out.set(id, list);
  }
  return out;
}

/** Добавляет цитаты и реакции к сообщениям (viewerId — кто смотрит, 0 — гость) */
export function decorate(db: Database, rows: ChatMessageRow[], viewerId = 0): ChatMessageRow[] {
  const reactions = reactionsFor(db, rows.map((row) => row.id), viewerId);
  const replyIds = [...new Set(rows.map((row) => row.replyTo).filter(Boolean))];
  const replies = new Map<number, NonNullable<ChatMessageRow["reply"]>>();
  if (replyIds.length) {
    const marks = replyIds.map(() => "?").join(",");
    for (const row of db.prepare(`SELECT id, nickname, body, kind, deleted_at FROM chat_messages WHERE id IN (${marks})`).all(...replyIds)) {
      const deleted = num(row.deleted_at) > 0;
      replies.set(num(row.id), {
        id: num(row.id),
        nickname: str(row.nickname),
        text: deleted ? "" : str(row.body).slice(0, 110),
        kind: kindOf(row.kind),
        deleted,
      });
    }
  }
  return rows.map((row) => ({
    ...row,
    reply: row.replyTo ? (replies.get(row.replyTo) ?? null) : undefined,
    reactions: reactions.get(row.id) ?? [],
  }));
}

/** Лёгкая сводка по последним сообщениям: то, что может измениться после показа */
export function chatPatches(db: Database, viewerId: number, limit = 80): { id: number; r: ChatReaction[]; e: number; d: boolean; b?: string }[] {
  const rows = listChatMessages(db, limit);
  const reactions = reactionsFor(db, rows.map((row) => row.id), viewerId);
  return rows.map((row) => ({
    id: row.id,
    r: reactions.get(row.id) ?? [],
    e: row.editedAt,
    d: row.deleted,
    ...(row.editedAt ? { b: row.body } : {}),
  }));
}

/** Добавляет к сообщениям аватар и рамку автора из его профиля */
export function withAuthors(db: Database, rows: ChatMessageRow[]): ChatMessageRow[] {
  const looks = looksOf(db, rows.map((row) => row.userId));
  return rows.map((row) => ({ ...row, ...(looks.get(row.userId) ?? NO_LOOK) }));
}
