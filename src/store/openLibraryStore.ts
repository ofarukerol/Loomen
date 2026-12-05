// Açık Kitaplık kaydı (LOM-103): liste, arama/süzgeç durumu, toplu indirme kuyruğu ve ilerleme.
//
// Ayrı küçük store: useAppStore'a yalnız kalıcı anahtar (`openLibraryOn`) ve inen kitabı rafa
// alan eylem (`libraryAddDownloaded`) eklendi. Kurallar:
//  - Ağa çıkan her şey çekirdekteki ağ kapısından (`createOpenLibraryNet`) geçer; kapı her çağrıda
//    `openLibraryAllowed()`'ı sorar: anahtar kapalıysa, Kütüphane kapalıysa ya da mobildeysek komut
//    çağrılmaz.
//  - Ağa yalnız kullanıcı eylemiyle çıkılır: `fetchCatalog`, `startDownload`, `resume`, `retry`.
//    Keşfet açılınca yalnız `prepare` koşar: adres listesi dolu mu (Rust sabiti, ağsız) ve cihazdaki
//    önbellek liste okunur. Liste kendiliğinden yenilenmez.
//  - Kuyruk cihaza yazılır; yeniden açılışta HEP "durduruldu" okunur (decodeQueue), kullanıcı
//    "Sürdür" demeden indirme başlamaz.

import { create } from "zustand";
import i18n from "../i18n";
import { isTauri } from "../core/vault";
import { newBook, type Book } from "../core/library";
import {
  CatalogRejectedError,
  DownloadRejectedError,
  OpenLibraryDisabledError,
  OPEN_LIBRARY_REGION,
  activeItem,
  createOpenLibraryNet,
  createQueue,
  decodeQueue,
  encodeQueue,
  epubChapterTexts,
  indexCatalog,
  nextItem,
  parseCatalog,
  planDownload,
  queueReduce,
  searchBookTexts,
  suggestedFileName,
  type BookText,
  type CatalogFilters,
  type CatalogIndex,
  type DownloadPlan,
  type DownloadQueue,
  type DownloadTarget,
  type QueueEvent,
  type QueueItem,
  type TextHit,
} from "../core/openLibrary";
import { notifyError, useAppStore } from "./useAppStore";

/** Kitaplık için ağa çıkılabilir mi: anahtar ve Kütüphane açık, masaüstü uygulaması. */
export function openLibraryAllowed(): boolean {
  const s = useAppStore.getState();
  return s.openLibraryOn && s.features.library && isTauri() && !s.platformMobile;
}

const net = createOpenLibraryNet(openLibraryAllowed);

/** Kuyruğun cihazdaki yeri (yalnız bu cihaz; kasaya yazılmaz). */
const QUEUE_KEY = "loomen.openLibrary.queue";
/** Önbellek liste: `<appData>/loomen#library/open-library/catalog.<ülke>.json`. */
const CACHE_DIR = "open-library";
const CACHE_FILE = `catalog.${OPEN_LIBRARY_REGION}.json`;

export type CatalogStatus = "idle" | "loading" | "ready" | "error";
export type LibraryTab = "shelf" | "discover";

export interface OpenLibraryState {
  /** Kütüphane ekranındaki sekme (okuyucudan dönünce korunur). */
  tab: LibraryTab;
  /** Liste durumu; `ready` iken `index` doludur. */
  status: CatalogStatus;
  /** Adres listesi dolu mu (null = henüz sorulmadı). Boşsa "henüz ayarlanmadı". */
  configured: boolean | null;
  error: string | null;
  /** Liste yedek adresten geldi. */
  mirror: boolean;
  index: CatalogIndex | null;
  prepared: boolean;

  text: string;
  filters: CatalogFilters;
  page: number;
  /** Açık kitap sayfası (katalog anahtarı). */
  selected: string | null;
  /** Onay bekleyen toplu indirme. */
  plan: DownloadPlan | null;
  queue: DownloadQueue | null;

  /** İndirilmiş kitapların metninde arama. */
  textHits: TextHit[];
  textBusy: boolean;

  setTab: (tab: LibraryTab) => void;
  prepare: () => Promise<void>;
  fetchCatalog: () => Promise<void>;
  setText: (text: string) => void;
  setFilter: (key: keyof CatalogFilters, value: string | null) => void;
  clearFilters: () => void;
  setPage: (page: number) => void;
  select: (key: string | null) => void;
  /** Hedefin planını kur ve onaya aç (kitap sayısı + toplam boyut). */
  askDownload: (target: DownloadTarget) => void;
  closePlan: () => void;
  /** Onaylanan planı indirmeye başla. */
  startDownload: (plan: DownloadPlan) => void;
  /** Tek kitabı indir (boyutu kitap sayfasında yazar; ayrı onay yok). */
  downloadBook: (key: string) => void;
  pause: () => void;
  resume: () => void;
  retry: () => void;
  /** Kuyruğu bırak (süren indirme durur; inmiş kitaplar rafta kalır). */
  discard: () => void;
  searchTexts: (query: string) => Promise<void>;
}

function saveQueue(q: DownloadQueue | null): void {
  try {
    if (!q || q.status === "done") localStorage.removeItem(QUEUE_KEY);
    else localStorage.setItem(QUEUE_KEY, encodeQueue(q));
  } catch (e) {
    console.warn("[open-library] kuyruk yazılamadı:", e);
  }
}

function loadQueue(): DownloadQueue | null {
  try {
    return decodeQueue(localStorage.getItem(QUEUE_KEY));
  } catch {
    return null;
  }
}

async function cachePath(): Promise<{ dir: string; file: string }> {
  const { appDataDir, join } = await import("@tauri-apps/api/path");
  const { LIBRARY_FILES_DIR } = await import("../core/library/types");
  const dir = await join(await appDataDir(), LIBRARY_FILES_DIR, CACHE_DIR);
  return { dir, file: await join(dir, CACHE_FILE) };
}

/** Önbellek listeyi oku (ağsız). Yoksa ya da okunamazsa null. */
async function readCache(): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    const fs = await import("@tauri-apps/plugin-fs");
    const { file } = await cachePath();
    if (!(await fs.exists(file))) return null;
    return await fs.readTextFile(file);
  } catch (e) {
    console.warn("[open-library] önbellek okunamadı:", e);
    return null;
  }
}

/** Listeyi önbelleğe yaz: önce yan dosya, sonra yerine taşıma (yarım dosya kalmaz). */
async function writeCache(body: string): Promise<void> {
  if (!isTauri()) return;
  try {
    const fs = await import("@tauri-apps/plugin-fs");
    const { dir, file } = await cachePath();
    if (!(await fs.exists(dir))) await fs.mkdir(dir, { recursive: true });
    await fs.writeTextFile(`${file}.tmp`, body);
    await fs.rename(`${file}.tmp`, file);
  } catch (e) {
    console.warn("[open-library] önbelleğe yazılamadı:", e);
  }
}

/** Kuyruktaki kitabın kütüphane kaydı (not yolu rafa alınırken verilir). */
function bookOfItem(it: QueueItem, now: number): Book {
  const book = newBook(
    { hash: it.file.sha256, size: it.file.size, fileName: suggestedFileName(it), format: it.format, notePath: "_.md", title: it.title },
    now,
  );
  if (it.author) book.author = it.author;
  book.origin = it.origin;
  return book;
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Rafta olan kitapların kimlikleri (toplu seçimde ayıklanır). */
const shelfIds = () => new Set(useAppStore.getState().books.map((b) => b.id));

/** İndirilmiş kitapların metni (kimlik → metin); bir kez çıkarılır. */
const textCache = new Map<string, BookText>();
let pumping = false;
let activeRequest: string | null = null;
let textSeq = 0;

export const useOpenLibrary = create<OpenLibraryState>()((set, get) => {
  const apply = (ev: QueueEvent) => {
    const q = get().queue;
    if (!q) return;
    const next = queueReduce(q, ev, Date.now());
    if (next === q) return;
    set({ queue: next });
    if (ev.type !== "progress") saveQueue(next);
  };

  /** Sıradaki kitapları tek tek indir; kuyruk durunca ya da bitince çıkar. */
  async function pump(): Promise<void> {
    if (pumping) return;
    pumping = true;
    try {
      for (;;) {
        const q = get().queue;
        const it = q ? nextItem(q) : null;
        if (!q || !it) break;
        if (!openLibraryAllowed()) {
          apply({ type: "pause" });
          break;
        }
        apply({ type: "started", key: it.key });
        const requestId = `ol-${q.id}-${it.key.replace(/[^A-Za-z0-9_-]/g, "_")}`;
        activeRequest = requestId;
        try {
          const r = await net.download(it, requestId, (received) => apply({ type: "progress", key: it.key, received }));
          if (r.cancelled) {
            apply({ type: "cancelled", key: it.key });
            continue;
          }
          const res = await useAppStore.getState().libraryAddDownloaded(bookOfItem(it, Date.now()), { note: q.items.length === 1 });
          if (res === "added" || res === "exists") apply({ type: "finished", key: it.key });
          else apply({ type: "failed", key: it.key, error: i18n.t(`library.discover.addFailed.${res}`) });
        } catch (e) {
          if (e instanceof OpenLibraryDisabledError) {
            apply({ type: "pause" });
            break;
          }
          const msg = e instanceof DownloadRejectedError ? i18n.t("library.discover.rejected") : errText(e);
          console.error("[open-library] indirilemedi:", it.key, e);
          apply({ type: "failed", key: it.key, error: msg });
        } finally {
          activeRequest = null;
        }
      }
    } finally {
      pumping = false;
    }
    const q = get().queue;
    if (q?.status === "done") {
      const failed = q.items.filter((i) => i.state === "failed").length;
      if (failed) void notifyError(i18n.t("library.discover.doneWithErrors", { count: failed }), "info");
      void useAppStore.getState().libraryLoadCovers();
    }
  }

  const stopActive = () => {
    if (activeRequest) void net.cancel(activeRequest);
  };

  return {
    tab: "shelf",
    status: "idle",
    configured: null,
    error: null,
    mirror: false,
    index: null,
    prepared: false,
    text: "",
    filters: {},
    page: 0,
    selected: null,
    plan: null,
    queue: loadQueue(),
    textHits: [],
    textBusy: false,

    setTab: (tab) => set({ tab: tab === "discover" ? "discover" : "shelf" }),

    prepare: async () => {
      if (get().prepared || !openLibraryAllowed()) return;
      set({ prepared: true });
      // Ağsız: Rust yalnız adres sabitine bakar.
      const configured = await net.configured();
      set({ configured });
      if (get().index) return;
      const raw = await readCache();
      if (!raw) return;
      const parsed = parseCatalog(raw);
      if (parsed.ok && !get().index) set({ index: indexCatalog(parsed.catalog), status: "ready", error: null });
    },

    fetchCatalog: async () => {
      if (get().status === "loading") return;
      if (!openLibraryAllowed()) return;
      set({ status: "loading", error: null });
      try {
        if (!(await net.configured())) {
          set({ configured: false, status: get().index ? "ready" : "idle" });
          return;
        }
        set({ configured: true });
        const { catalog, mirror } = await net.loadCatalog();
        set({ index: indexCatalog(catalog), status: "ready", mirror, page: 0 });
        await writeCache(JSON.stringify(catalog));
      } catch (e) {
        if (e instanceof OpenLibraryDisabledError) {
          set({ status: get().index ? "ready" : "idle" });
          return;
        }
        console.error("[open-library] liste alınamadı:", e);
        const msg = e instanceof CatalogRejectedError ? i18n.t("library.discover.catalogRejected") : errText(e);
        // Önbellekteki liste varsa gösterilmeye devam eder.
        set({ status: get().index ? "ready" : "error", error: msg });
      }
    },

    setText: (text) => set({ text, page: 0 }),
    setFilter: (key, value) => set((s) => ({ filters: { ...s.filters, [key]: value }, page: 0 })),
    clearFilters: () => set({ filters: {}, page: 0 }),
    setPage: (page) => set({ page: Math.max(0, Math.trunc(page) || 0) }),
    select: (key) => set({ selected: key }),

    askDownload: (target) => {
      const idx = get().index;
      if (!idx) return;
      set({ plan: planDownload(idx, target, shelfIds()) });
    },
    closePlan: () => set({ plan: null }),

    startDownload: (plan) => {
      const idx = get().index;
      set({ plan: null });
      if (!idx || !openLibraryAllowed()) return;
      const cur = get().queue;
      if (cur && cur.status !== "done") {
        void notifyError(i18n.t("library.discover.busyQueue"), "info");
        return;
      }
      // Onaydan sonra rafa eklenen kitap yeniden inmesin.
      const fresh = planDownload(idx, plan.target, shelfIds());
      if (fresh.count === 0) {
        void notifyError(i18n.t("library.discover.allOnShelf"), "info");
        return;
      }
      const q = createQueue(idx, fresh, `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, Date.now());
      set({ queue: q });
      saveQueue(q);
      void pump();
    },

    downloadBook: (key) => {
      const idx = get().index;
      if (idx) get().startDownload(planDownload(idx, { kind: "book", key }, shelfIds()));
    },

    pause: () => {
      apply({ type: "pause" });
      stopActive();
    },

    resume: () => {
      if (!openLibraryAllowed()) return;
      apply({ type: "resume" });
      void pump();
    },

    retry: () => {
      if (!openLibraryAllowed()) return;
      apply({ type: "retry" });
      void pump();
    },

    discard: () => {
      const q = get().queue;
      if (q && activeItem(q)) stopActive();
      set({ queue: null });
      saveQueue(null);
    },

    searchTexts: async (query) => {
      const seq = ++textSeq;
      if ([...query.trim()].length < 2) {
        set({ textHits: [], textBusy: false });
        return;
      }
      // Yalnız cihazdaki, Açık Kitaplık'tan inmiş e-kitaplar (ağ yok).
      const app = useAppStore.getState();
      const books = app.books.filter((b) => b.origin?.kind === "open-library" && b.format === "epub");
      if (!books.length) {
        set({ textHits: [], textBusy: false });
        return;
      }
      set({ textBusy: true });
      const texts: BookText[] = [];
      for (const b of books) {
        let t = textCache.get(b.id);
        if (!t) {
          try {
            const bytes = await app.libraryReadFile(b.id);
            t = { bookId: b.id, title: b.title, chapters: epubChapterTexts(bytes) };
            textCache.set(b.id, t);
          } catch (e) {
            console.warn("[open-library] kitap metni okunamadı:", b.id, e);
            continue;
          }
        }
        texts.push(t);
        if (seq !== textSeq) return;
      }
      if (seq !== textSeq) return;
      set({ textHits: searchBookTexts(texts, query, { limit: 30, perBook: 3 }), textBusy: false });
    },
  };
});

// Anahtar kapanınca süren indirme durur (ağa çıkılmaz); kuyruk "durduruldu" kalır.
useAppStore.subscribe((s, prev) => {
  const on = s.openLibraryOn && s.features.library;
  const was = prev.openLibraryOn && prev.features.library;
  if (was && !on) {
    const st = useOpenLibrary.getState();
    if (st.queue?.status === "running") st.pause();
  }
});
