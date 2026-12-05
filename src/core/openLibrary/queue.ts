// Açık Kitaplık indirme kuyruğu (LOM-103) — saf durum makinesi.
//
// Kuyruk bir toplu indirmenin bütün kitaplarını taşır; aynı anda tek kitap iner. Durdurulunca
// inmekte olan kitap "bekliyor"a döner (Rust yarım dosyayı korur, sonraki çağrı oradan sürer);
// inmiş kitaplar yeniden inmez. Kuyruk cihaz ayarına yazılabilir: yeniden açılışta okunan kuyruk
// HEP "durduruldu" olur — uygulama kullanıcı "Sürdür" demeden ağa çıkmaz.
//
// Olaylar geçersizse (yanlış durumda, bilinmeyen kitap) kuyruk aynen döner (aynı nesne).

import { decodeOrigin, encodeOrigin } from "../library/codec";
import type { BookOrigin } from "../library/types";
import { authorName, isSafePath, type CatalogIndex } from "./catalog";
import { originOf } from "./book";
import type { DownloadPlan, DownloadTarget } from "./plan";
import { OPEN_LIBRARY_FORMATS, type CatalogFile, type OpenLibraryFormat } from "./types";

export const QUEUE_VERSION = 1;

export type QueueItemState = "pending" | "downloading" | "done" | "failed";
export type QueueStatus = "running" | "paused" | "done";

export interface QueueItem {
  key: string;
  title: string;
  author?: string;
  format: OpenLibraryFormat;
  file: CatalogFile;
  origin: BookOrigin;
  state: QueueItemState;
  /** Bu kitaptan inen bayt (ilerleme gösterimi). */
  received: number;
  attempts: number;
  error?: string;
}

export interface DownloadQueue {
  v: 1;
  id: string;
  target: DownloadTarget;
  status: QueueStatus;
  items: QueueItem[];
  createdAt: number;
  updatedAt: number;
}

export type QueueEvent =
  | { type: "pause" }
  | { type: "resume" }
  /** Başarısız kitapları yeniden sıraya al. */
  | { type: "retry" }
  | { type: "started"; key: string }
  | { type: "progress"; key: string; received: number }
  | { type: "finished"; key: string }
  /** Rust indirmeyi durdurdu (`cancelled: true`); yarım dosya korunur. */
  | { type: "cancelled"; key: string }
  | { type: "failed"; key: string; error: string };

/** Plandan yeni kuyruk (çalışır durumda; ilk kitap `nextItem` ile alınır). */
export function createQueue(idx: CatalogIndex, plan: DownloadPlan, id: string, now: number): DownloadQueue {
  const items: QueueItem[] = plan.books.map((b) => {
    const it: QueueItem = {
      key: b.key,
      title: b.title,
      format: b.format,
      file: { ...b.file },
      origin: originOf(idx, b),
      state: "pending",
      received: 0,
      attempts: 0,
    };
    const author = authorName(idx, b);
    if (author) it.author = author;
    return it;
  });
  return { v: QUEUE_VERSION, id, target: plan.target, status: items.length ? "running" : "done", items, createdAt: now, updatedAt: now };
}

const open = (items: QueueItem[]) => items.some((i) => i.state === "pending" || i.state === "downloading");

/** Sıradaki kitap: kuyruk çalışıyorsa ve inen yoksa ilk bekleyen. */
export function nextItem(q: DownloadQueue): QueueItem | null {
  if (q.status !== "running" || q.items.some((i) => i.state === "downloading")) return null;
  return q.items.find((i) => i.state === "pending") ?? null;
}

/** Süren indirme (varsa). */
export function activeItem(q: DownloadQueue): QueueItem | null {
  return q.items.find((i) => i.state === "downloading") ?? null;
}

function withItem(q: DownloadQueue, key: string, from: QueueItemState[], patch: (i: QueueItem) => QueueItem, now: number): DownloadQueue {
  const at = q.items.findIndex((i) => i.key === key);
  if (at < 0 || !from.includes(q.items[at].state)) return q;
  const items = q.items.slice();
  items[at] = patch(items[at]);
  return { ...q, items, updatedAt: now };
}

const settle = (q: DownloadQueue): DownloadQueue => (q.status === "running" && !open(q.items) ? { ...q, status: "done" } : q);

export function queueReduce(q: DownloadQueue, ev: QueueEvent, now: number): DownloadQueue {
  switch (ev.type) {
    case "pause": {
      if (q.status !== "running") return q;
      const items = q.items.map((i) => (i.state === "downloading" ? { ...i, state: "pending" as const } : i));
      return { ...q, status: "paused", items, updatedAt: now };
    }
    case "resume": {
      if (q.status !== "paused") return q;
      return { ...q, status: open(q.items) ? "running" : "done", updatedAt: now };
    }
    case "retry": {
      if (!q.items.some((i) => i.state === "failed") || q.status === "running") return q;
      const items = q.items.map((i) => {
        if (i.state !== "failed") return i;
        const { error: _drop, ...rest } = i;
        return { ...rest, state: "pending" as const };
      });
      return { ...q, status: "running", items, updatedAt: now };
    }
    case "started": {
      if (nextItem(q)?.key !== ev.key) return q;
      return withItem(q, ev.key, ["pending"], (i) => ({ ...i, state: "downloading", attempts: i.attempts + 1 }), now);
    }
    case "progress": {
      if (!Number.isFinite(ev.received)) return q;
      return withItem(q, ev.key, ["downloading"], (i) => ({ ...i, received: Math.max(0, Math.min(i.file.size, Math.trunc(ev.received))) }), now);
    }
    case "finished": {
      const next = withItem(
        q,
        ev.key,
        ["downloading", "pending"],
        (i) => {
          const { error: _drop, ...rest } = i;
          return { ...rest, state: "done", received: i.file.size };
        },
        now,
      );
      return next === q ? q : settle(next);
    }
    case "cancelled": {
      const next = withItem(q, ev.key, ["downloading"], (i) => ({ ...i, state: "pending" }), now);
      if (next === q) return q;
      return next.status === "running" ? { ...next, status: "paused" } : next;
    }
    case "failed": {
      const next = withItem(q, ev.key, ["downloading"], (i) => ({ ...i, state: "failed", error: ev.error || "?" }), now);
      return next === q ? q : settle(next);
    }
  }
}

export interface QueueProgress {
  total: number;
  done: number;
  failed: number;
  pending: number;
  bytesTotal: number;
  bytesDone: number;
  /** 0..1 (bayta göre). */
  fraction: number;
}

export function queueProgress(q: DownloadQueue): QueueProgress {
  let done = 0,
    failed = 0,
    bytesTotal = 0,
    bytesDone = 0;
  for (const i of q.items) {
    bytesTotal += i.file.size;
    if (i.state === "done") {
      done++;
      bytesDone += i.file.size;
    } else {
      if (i.state === "failed") failed++;
      bytesDone += Math.min(i.received, i.file.size);
    }
  }
  const total = q.items.length;
  return { total, done, failed, pending: total - done - failed, bytesTotal, bytesDone, fraction: bytesTotal ? bytesDone / bytesTotal : 1 };
}

// ─── Saklama ───────────────────────────────────────────────────────────────────────

/** Cihaz ayarına yazılacak metin; alanlar sabit sırayla. */
export function encodeQueue(q: DownloadQueue): string {
  return JSON.stringify({
    v: QUEUE_VERSION,
    id: q.id,
    target: q.target,
    status: q.status,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
    items: q.items.map((i) => {
      const o: Record<string, unknown> = { key: i.key, title: i.title };
      if (i.author) o.author = i.author;
      o.format = i.format;
      o.file = { path: i.file.path, size: i.file.size, sha256: i.file.sha256 };
      o.origin = encodeOrigin(i.origin);
      o.state = i.state;
      o.received = i.received;
      o.attempts = i.attempts;
      if (i.error) o.error = i.error;
      return o;
    }),
  });
}

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const STATES: readonly QueueItemState[] = ["pending", "downloading", "done", "failed"];
const STATUSES: readonly QueueStatus[] = ["running", "paused", "done"];

function decodeTarget(v: unknown): DownloadTarget | null {
  if (!isObj(v)) return null;
  if (v.kind === "book" && typeof v.key === "string" && v.key) return { kind: "book", key: v.key };
  if (v.kind === "author" && typeof v.authorId === "string" && v.authorId) return { kind: "author", authorId: v.authorId };
  if (v.kind === "category" && typeof v.categoryId === "string" && v.categoryId) return { kind: "category", categoryId: v.categoryId };
  return null;
}

/**
 * Saklanan kuyruğu oku; bozuksa null. Uygulama yeniden açıldığında inen kitap "bekliyor"a, çalışan
 * kuyruk "durduruldu"ya döner: kullanıcı sürdürmeden ağa çıkılmaz.
 */
export function decodeQueue(raw: string | null | undefined): DownloadQueue | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(v) || v.v !== QUEUE_VERSION || typeof v.id !== "string" || !v.id || !Array.isArray(v.items)) return null;
  const target = decodeTarget(v.target);
  if (!target || !STATUSES.includes(v.status as QueueStatus) || !isInt(v.createdAt) || !isInt(v.updatedAt)) return null;
  const items: QueueItem[] = [];
  const keys = new Set<string>();
  for (const x of v.items) {
    if (!isObj(x) || typeof x.key !== "string" || !x.key || keys.has(x.key) || typeof x.title !== "string") return null;
    if (!(OPEN_LIBRARY_FORMATS as readonly string[]).includes(x.format as string)) return null;
    const f = x.file;
    if (!isObj(f) || !isSafePath(f.path) || !isInt(f.size) || f.size <= 0 || typeof f.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(f.sha256))
      return null;
    const origin = decodeOrigin(x.origin);
    if (!origin || !STATES.includes(x.state as QueueItemState) || !isInt(x.received) || !isInt(x.attempts)) return null;
    keys.add(x.key);
    const it: QueueItem = {
      key: x.key,
      title: x.title,
      format: x.format as OpenLibraryFormat,
      file: { path: f.path as string, size: f.size, sha256: f.sha256 },
      origin,
      state: x.state === "downloading" ? "pending" : (x.state as QueueItemState),
      received: Math.min(x.received, f.size),
      attempts: x.attempts,
    };
    if (typeof x.author === "string" && x.author) it.author = x.author;
    if (typeof x.error === "string" && x.error) it.error = x.error;
    items.push(it);
  }
  // Açık iş varsa hep "durduruldu" (çalışıyor ya da tutarsız "bitti" kaydı dahil).
  const status: QueueStatus = open(items) ? "paused" : "done";
  return { v: QUEUE_VERSION, id: v.id, target, status, items, createdAt: v.createdAt, updatedAt: v.updatedAt };
}
