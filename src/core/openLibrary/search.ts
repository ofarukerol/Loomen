// Açık Kitaplık araması (LOM-103) — saf. Ad ve yazar (başka yazımları dahil) aranır; kategori,
// dil, dönem, kaynak ve yazara göre süzülür; sonuç sayfalanır (binlerce kitap tek seferde çizilmez).
//
// Katlama: Türkçe katlama + aksan atma (`foldSearch`: "Buhârî" = "buhari"), çeviri yazı işaretleri
// (ʿ ʾ ') silinir. Arapçada harekeler (fetha, kesra, şedde, sükûn…) ve tatvil atılır, elif/ye/te
// biçimleri tek harfe iner: "صَحِيح" = "صحيح", "أ/إ/آ/ٱ" = "ا", "ى" = "ي", "ة" = "ه".

import { foldSearch } from "../search/search";
import type { CatalogIndex } from "./catalog";
import type { CatalogBook } from "./types";

/** Çeviri yazıda ayın/hemze işaretleri ve kesme: kelimeyi bölmesin, silinsin. */
const APOSTROPHES = /[ʻʼʾʿ‘’'`´]/g;

/**
 * Arama katlaması. `foldSearch` NFD'ye ayırıp birleşen işaretleri attığı için harekeler ve
 * hemzeli elifin (أ = ا + ٔ) işareti de düşer; ayrışmayan biçimler burada eşlenir.
 */
export function foldOpen(s: string): string {
  return foldSearch(s.replace(APOSTROPHES, ""))
    .replace(/ـ/g, "") // tatvil (ـ)
    .replace(/[ٱ-ٳٵ]/g, "ا") // ٱ ٲ ٳ ٵ → ا
    .replace(/[ىی]/g, "ي") // ى ی → ي
    .replace(/ة/g, "ه") // ة → ه
    .replace(/ک/g, "ك") // ک → ك
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** Arama kelimeleri: harf ve rakam dizileri. */
export function searchTokens(s: string): string[] {
  return foldOpen(s).match(/[\p{L}\p{N}]+/gu) ?? [];
}

// ─── Dönem ────────────────────────────────────────────────────────────────────────

/** Vefat yılı bilinmeyen kitapların dönemi. */
export const UNKNOWN_PERIOD = "unknown";

/**
 * Dönem kimliği: yazarın vefat yılının miladi yüzyılı. 870 → "c9", 1924 → "c20", MÖ 399 (-399)
 * → "c-4"; bilinmiyorsa "unknown". Görünen adı arayüz verir.
 */
export function periodOf(deathYear: number | null | undefined): string {
  if (deathYear === null || deathYear === undefined || !Number.isFinite(deathYear)) return UNKNOWN_PERIOD;
  const y = Math.trunc(deathYear);
  return y > 0 ? `c${Math.ceil(y / 100)}` : `c-${Math.floor(-y / 100) + 1}`;
}

/** Dönem kimliğinden yüzyıl (MÖ eksi); bilinmiyorsa null. */
export function periodCentury(id: string): number | null {
  const m = /^c(-?\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
}

/** Dönemleri sırala: eskiden yeniye, "bilinmiyor" sonda. */
export function comparePeriods(a: string, b: string): number {
  const x = periodCentury(a);
  const y = periodCentury(b);
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  return x - y;
}

// ─── Dizin ────────────────────────────────────────────────────────────────────────

interface Entry {
  book: CatalogBook;
  title: string[];
  titleCompact: string;
  author: string[];
  authorCompact: string;
  period: string;
  sortTitle: string;
}

const entryCache = new WeakMap<CatalogIndex, Entry[]>();

function entries(idx: CatalogIndex): Entry[] {
  let list = entryCache.get(idx);
  if (list) return list;
  list = idx.books.map((book) => {
    const a = book.authorId ? idx.authors.get(book.authorId) : undefined;
    const title = searchTokens(book.title);
    const author = a ? [a.name, ...a.variants].flatMap(searchTokens) : [];
    return {
      book,
      title,
      titleCompact: title.join(""),
      author,
      authorCompact: author.join(""),
      period: periodOf(a?.deathYear),
      sortTitle: foldOpen(book.title),
    };
  });
  entryCache.set(idx, list);
  return list;
}

/** Kitabın dönemi (yazarın vefat yılından). */
export function bookPeriod(idx: CatalogIndex, b: CatalogBook): string {
  return periodOf(b.authorId ? idx.authors.get(b.authorId)?.deathYear : null);
}

// ─── Arama ────────────────────────────────────────────────────────────────────────

/** Süzgeçler: undefined/null süzmez. `language: ""` dili bilinmeyen kitapları seçer. */
export interface CatalogFilters {
  /** Kategori; alt kategorileri de kapsar. */
  category?: string | null;
  language?: string | null;
  period?: string | null;
  source?: string | null;
  authorId?: string | null;
}

export interface CatalogQuery extends CatalogFilters {
  /** Ad ya da yazar araması; boşsa yalnız süzgeç uygulanır. */
  text?: string;
  /** 0'dan başlayan sayfa. */
  page?: number;
  pageSize?: number;
}

export interface CatalogPage {
  items: CatalogBook[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export const DEFAULT_PAGE_SIZE = 40;
export const MAX_PAGE_SIZE = 200;

type Dim = "category" | "language" | "period" | "source" | "authorId";

function passes(idx: CatalogIndex, e: Entry, f: CatalogFilters, skip?: Dim): boolean {
  const b = e.book;
  if (skip !== "category" && f.category != null) {
    const cat = idx.categories.get(f.category);
    if (!cat || !b.category || !cat.ids.has(b.category)) return false;
  }
  if (skip !== "language" && f.language != null && b.language !== f.language) return false;
  if (skip !== "period" && f.period != null && e.period !== f.period) return false;
  if (skip !== "source" && f.source != null && b.source !== f.source) return false;
  if (skip !== "authorId" && f.authorId != null && b.authorId !== f.authorId) return false;
  return true;
}

/** Bir kelimenin puanı: tam kelime > kelime başı > kelime içi; başlık yazardan önce gelir. 0 = yok. */
function tokenScore(e: Entry, q: string): number {
  if (e.title.includes(q)) return 6;
  if (e.author.includes(q)) return 5;
  if (e.title.some((w) => w.startsWith(q))) return 4;
  if (e.author.some((w) => w.startsWith(q))) return 3;
  if (e.titleCompact.includes(q)) return 2;
  if (e.authorCompact.includes(q)) return 1;
  return 0;
}

/** Bütün kelimeler eşleşmeli; puan toplamı döner (eşleşmezse 0). */
function score(e: Entry, query: string[]): number {
  let total = 0;
  for (const q of query) {
    const s = tokenScore(e, q);
    if (!s) return 0;
    total += s;
  }
  // Bütün sorgu bitişik olarak başlıkta geçiyorsa öne al ("sahih buhari" → "Sahîh-i Buhârî").
  if (query.length > 1 && e.titleCompact.includes(query.join(""))) total += 2;
  return total;
}

function matching(idx: CatalogIndex, q: CatalogQuery, skip?: Dim): { e: Entry; s: number }[] {
  const query = searchTokens(q.text ?? "");
  const out: { e: Entry; s: number }[] = [];
  for (const e of entries(idx)) {
    if (!passes(idx, e, q, skip)) continue;
    const s = query.length ? score(e, query) : 1;
    if (s) out.push({ e, s });
  }
  return out;
}

const byTitle = (a: Entry, b: Entry) =>
  a.sortTitle.localeCompare(b.sortTitle, "tr") || (a.book.key < b.book.key ? -1 : a.book.key > b.book.key ? 1 : 0);

/** Bütün eşleşenler, sıralı (puan, sonra ad). Toplu seçim de bunu kullanır. */
export function searchAll(idx: CatalogIndex, q: CatalogQuery): CatalogBook[] {
  return matching(idx, q)
    .sort((x, y) => y.s - x.s || byTitle(x.e, y.e))
    .map((x) => x.e.book);
}

/** Arama + süzgeç + sayfa. Sayfa taşarsa son sayfaya çekilir. */
export function searchCatalog(idx: CatalogIndex, q: CatalogQuery): CatalogPage {
  const all = searchAll(idx, q);
  const pageSize = Math.max(1, Math.min(MAX_PAGE_SIZE, Math.trunc(q.pageSize ?? DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE));
  const pageCount = Math.max(1, Math.ceil(all.length / pageSize));
  const page = Math.max(0, Math.min(pageCount - 1, Math.trunc(q.page ?? 0) || 0));
  return { items: all.slice(page * pageSize, (page + 1) * pageSize), total: all.length, page, pageSize, pageCount };
}

export interface CatalogFacets {
  /** Kategori → kitap sayısı (alt kategoriler dahil). */
  categories: Map<string, number>;
  languages: Map<string, number>;
  periods: Map<string, number>;
  sources: Map<string, number>;
}

/**
 * Süzgeç seçeneklerinin sayıları: her boyut, öteki süzgeçler ve arama uygulanmış hâlde sayılır
 * (seçili kategori kendi listesini daraltmaz, başka kategoriye geçilebilir).
 */
export function catalogFacets(idx: CatalogIndex, q: CatalogQuery): CatalogFacets {
  const inc = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  const categories = new Map<string, number>();
  for (const { e } of matching(idx, q, "category")) {
    for (let id = e.book.category; id; id = idx.categories.get(id)?.parent ?? null) inc(categories, id);
  }
  const languages = new Map<string, number>();
  for (const { e } of matching(idx, q, "language")) inc(languages, e.book.language);
  const periods = new Map<string, number>();
  for (const { e } of matching(idx, q, "period")) inc(periods, e.period);
  const sources = new Map<string, number>();
  for (const { e } of matching(idx, q, "source")) inc(sources, e.book.source);
  return { categories, languages, periods, sources };
}
