// Açık Kitaplık listesinin şüpheci okunuşu ve dizini (LOM-103) — saf.
//
// Kurallar `scripts/open-library/app-catalog.mjs` → `validateAppCatalog` ile birebir: üst alanlar,
// sürüm, kaynak/kategori/yazar/kitap alanları tam ve doğru olmalı; tek bir kural tutmazsa liste
// HİÇ kullanılmaz (yarım liste, izni belirsiz kitabı göstermeye kapı açardı).
//
// Ülke süzgeci: listenin `region` alanı uygulamanın ülkesine (TR) eşit değilse liste reddedilir.
// Liste ülkeye özel üretildiği için içindeki her kitap o ülke için onaylıdır; başka ülkenin listesi
// Türkiye için geçerli sayılmaz.

import {
  OPEN_LIBRARY_CATALOG_VERSION,
  OPEN_LIBRARY_COVER_FORMATS,
  OPEN_LIBRARY_FORMATS,
  OPEN_LIBRARY_REGION,
  type Catalog,
  type CatalogAuthor,
  type CatalogBook,
  type CatalogCategory,
  type CatalogSource,
} from "./types";

export type CatalogError =
  | "json" // metin JSON değil
  | "shape" // alanlar sözleşmeye uymuyor
  | "version" // bilinmeyen sürüm
  | "region"; // başka ülkenin listesi

export type ParseCatalogResult = { ok: true; catalog: Catalog } | { ok: false; error: CatalogError; detail: string };

const CATALOG_KEYS = ["version", "region", "snapshot", "sources", "categories", "authors", "books"];
const BOOK_KEYS = ["key", "title", "authorId", "category", "language", "source", "format", "license", "file", "cover"];
const REGION_RE = /^[A-Z]{2}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const LANG_RE = /^[a-z]{2,3}$/;
/** Kaynak ve çekim adları; yol parçası (scripts/open-library/rights.mjs `segment`). */
const SEGMENT_RE = /^[a-z0-9][a-z0-9._-]*$/i;
/** Lisans kimliği sade biçimde olmalı (rights.mjs `normalizeLicense` sonucu kendisi). */
export const normalizeLicense = (v: string): string =>
  v.trim().toLowerCase().replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const sameKeys = (o: unknown, keys: string[]): o is Record<string, unknown> =>
  isObj(o) && Object.keys(o).length === keys.length && keys.every((k) => k in o);
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
export const isSegment = (s: unknown): s is string => typeof s === "string" && SEGMENT_RE.test(s) && s !== "..";
/** Göreli dosya yolu: her parça güvenli, toplam 512 karakteri aşmaz (`..`, `/` ile başlama yok). */
export const isSafePath = (p: unknown): p is string =>
  typeof p === "string" && p.length <= 512 && p.split("/").every(isSegment);
const isHttps = (u: unknown): boolean => {
  if (typeof u !== "string") return false;
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
};
const ext = (p: string) => {
  const name = p.slice(p.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};
const fileOk = (f: unknown): boolean =>
  sameKeys(f, ["path", "size", "sha256"]) &&
  isSafePath(f.path) &&
  Number.isSafeInteger(f.size) &&
  (f.size as number) > 0 &&
  typeof f.sha256 === "string" &&
  SHA_RE.test(f.sha256);

class Reject extends Error {
  constructor(
    readonly code: CatalogError,
    detail: string,
  ) {
    super(detail);
  }
}
const fail = (detail: string, code: CatalogError = "shape"): never => {
  throw new Reject(code, detail);
};

/**
 * Listeyi oku ve denetle. Girdi ham metin (Rust'tan gelen) ya da çözülmüş JSON olabilir.
 * `region` uygulamanın ülkesidir; ilk sürümde hep TR.
 */
export function parseCatalog(input: unknown, region: string = OPEN_LIBRARY_REGION): ParseCatalogResult {
  let c: unknown = input;
  if (typeof input === "string") {
    try {
      c = JSON.parse(input);
    } catch {
      return { ok: false, error: "json", detail: "Liste JSON değil." };
    }
  }
  try {
    return { ok: true, catalog: validate(c, region) };
  } catch (e) {
    if (e instanceof Reject) return { ok: false, error: e.code, detail: e.message };
    throw e;
  }
}

function validate(c: unknown, region: string): Catalog {
  if (!isObj(c)) return fail("Liste nesne değil.");
  if (c.version !== OPEN_LIBRARY_CATALOG_VERSION) fail(`Desteklenmeyen liste sürümü: ${String(c.version)}`, "version");
  if (!sameKeys(c, CATALOG_KEYS)) fail("Üst alanlar sözleşmeye uymuyor.");
  if (typeof c.region !== "string" || !REGION_RE.test(c.region)) fail("Ülke kodu geçersiz.");
  // Türkiye onayı başka ülkeye, başka ülkenin onayı Türkiye'ye geçmez.
  if (c.region !== region) fail(`Liste ${String(c.region)} için; uygulama ${region} listesini kabul eder.`, "region");
  if (!isSegment(c.snapshot)) fail("Çekim adı geçersiz.");
  for (const k of ["sources", "categories", "authors", "books"]) if (!Array.isArray(c[k])) fail(`${k} dizi olmalı.`);

  const sources = new Set<string>();
  const outSources: CatalogSource[] = [];
  for (const s of c.sources as unknown[]) {
    if (!sameKeys(s, ["id", "name"]) || !isSegment(s.id) || !text(s.name) || sources.has(s.id)) fail("Kaynak geçersiz.");
    const src = s as Record<string, string>;
    sources.add(src.id);
    outSources.push({ id: src.id, name: src.name });
  }

  const cats = new Set<string>();
  const walk = (nodes: unknown[], depth: number): CatalogCategory[] => {
    if (depth > 8) fail("Kategori ağacı çok derin.");
    return nodes.map((n) => {
      const leaf = sameKeys(n, ["id", "name"]);
      const branch = sameKeys(n, ["id", "name", "children"]) && Array.isArray(n.children) && n.children.length > 0;
      if ((!leaf && !branch) || !isObj(n) || !isSegment(n.id) || !text(n.name) || cats.has(n.id)) fail("Kategori geçersiz.");
      const node = n as Record<string, unknown>;
      cats.add(node.id as string);
      const out: CatalogCategory = { id: node.id as string, name: node.name as string };
      if (branch) out.children = walk(node.children as unknown[], depth + 1);
      return out;
    });
  };
  const outCats = walk(c.categories as unknown[], 0);

  const authors = new Set<string>();
  const outAuthors: CatalogAuthor[] = [];
  for (const a of c.authors as unknown[]) {
    if (
      !sameKeys(a, ["id", "name", "variants", "deathYear"]) ||
      !text(a.id) ||
      typeof a.name !== "string" ||
      authors.has(a.id) ||
      !Array.isArray(a.variants) ||
      a.variants.some((v) => typeof v !== "string") ||
      (a.deathYear !== null && !Number.isSafeInteger(a.deathYear))
    )
      fail("Yazar geçersiz.");
    const au = a as Record<string, unknown>;
    authors.add(au.id as string);
    outAuthors.push({
      id: au.id as string,
      name: au.name as string,
      variants: [...(au.variants as string[])],
      deathYear: au.deathYear as number | null,
    });
  }

  const keys = new Set<string>();
  const outBooks: CatalogBook[] = [];
  for (const b of c.books as unknown[]) {
    const where = `Kitap ${isObj(b) ? String(b.key) : "?"}`;
    if (!sameKeys(b, BOOK_KEYS) || typeof b.key !== "string" || keys.has(b.key) || !text(b.title)) fail(`${where} geçersiz.`);
    const book = b as Record<string, unknown>;
    const key = book.key as string;
    const m = key.match(/^([^:]+):([^:]+)$/);
    if (!m || !isSegment(m[1]) || !isSegment(m[2])) fail(`${where}: anahtar geçersiz.`);
    keys.add(key);
    if (book.authorId !== null && !authors.has(book.authorId as string)) fail(`${where}: yazar listede yok.`);
    if (book.category !== null && !cats.has(book.category as string)) fail(`${where}: kategori listede yok.`);
    if (!sources.has(book.source as string) || m![1] !== book.source) fail(`${where}: kaynak listede yok.`);
    if (typeof book.language !== "string" || (book.language && !LANG_RE.test(book.language))) fail(`${where}: dil geçersiz.`);
    const fmt = book.format as string;
    if (!(OPEN_LIBRARY_FORMATS as readonly string[]).includes(fmt) || !fileOk(book.file)) fail(`${where}: dosya ya da biçim geçersiz.`);
    const file = book.file as Record<string, unknown>;
    if (ext(file.path as string) !== fmt) fail(`${where}: dosya uzantısı biçimle uyuşmuyor.`);
    const cover = book.cover as Record<string, unknown> | null;
    if (cover !== null && (!fileOk(cover) || !(OPEN_LIBRARY_COVER_FORMATS as readonly string[]).includes(ext(cover.path as string))))
      fail(`${where}: kapak geçersiz.`);
    const lic = book.license;
    if (!sameKeys(lic, ["id", "name", "evidenceUrl"]) || typeof lic.id !== "string" || !lic.id || normalizeLicense(lic.id) !== lic.id || !text(lic.name) || !isHttps(lic.evidenceUrl))
      fail(`${where}: lisans ya da kanıtı geçersiz.`);
    const license = lic as Record<string, string>;
    const copy = (f: Record<string, unknown>) => ({ path: f.path as string, size: f.size as number, sha256: f.sha256 as string });
    outBooks.push({
      key,
      title: book.title as string,
      authorId: book.authorId as string | null,
      category: book.category as string | null,
      language: book.language as string,
      source: book.source as string,
      format: fmt as CatalogBook["format"],
      license: { id: license.id, name: license.name, evidenceUrl: license.evidenceUrl },
      file: copy(file),
      cover: cover ? copy(cover) : null,
    });
  }

  return {
    version: OPEN_LIBRARY_CATALOG_VERSION,
    region: c.region as string,
    snapshot: c.snapshot as string,
    sources: outSources,
    categories: outCats,
    authors: outAuthors,
    books: outBooks,
  };
}

// ─── Dizin ─────────────────────────────────────────────────────────────────────────

export interface CategoryInfo {
  id: string;
  name: string;
  /** Kökten bu kategoriye adlar (ör. ["İslami Eserler", "Hadis Metinleri"]). */
  path: string[];
  parent: string | null;
  /** Kendisi + bütün alt kategoriler. */
  ids: Set<string>;
}

export interface CatalogIndex {
  catalog: Catalog;
  books: CatalogBook[];
  byKey: Map<string, CatalogBook>;
  authors: Map<string, CatalogAuthor>;
  sources: Map<string, CatalogSource>;
  categories: Map<string, CategoryInfo>;
}

/** Arama ve toplu seçim için dizin kur. */
export function indexCatalog(catalog: Catalog): CatalogIndex {
  const categories = new Map<string, CategoryInfo>();
  const walk = (nodes: CatalogCategory[], parent: CategoryInfo | null): Set<string> => {
    const all = new Set<string>();
    for (const n of nodes) {
      const info: CategoryInfo = {
        id: n.id,
        name: n.name,
        path: [...(parent?.path ?? []), n.name],
        parent: parent?.id ?? null,
        ids: new Set([n.id]),
      };
      categories.set(n.id, info);
      for (const id of walk(n.children ?? [], info)) info.ids.add(id);
      for (const id of info.ids) all.add(id);
    }
    return all;
  };
  walk(catalog.categories, null);
  return {
    catalog,
    books: catalog.books,
    byKey: new Map(catalog.books.map((b) => [b.key, b])),
    authors: new Map(catalog.authors.map((a) => [a.id, a])),
    sources: new Map(catalog.sources.map((s) => [s.id, s])),
    categories,
  };
}

/** Kitabın yazar adı (yoksa undefined). */
export function authorName(idx: CatalogIndex, b: CatalogBook): string | undefined {
  const a = b.authorId ? idx.authors.get(b.authorId) : undefined;
  return a?.name || undefined;
}

/** Kitabın kategori adı (yoksa undefined). */
export function categoryName(idx: CatalogIndex, b: CatalogBook): string | undefined {
  return b.category ? idx.categories.get(b.category)?.name : undefined;
}

/** Kaynağın görünen adı (bilinmiyorsa kimliği). */
export function sourceName(idx: CatalogIndex, b: CatalogBook): string {
  return idx.sources.get(b.source)?.name ?? b.source;
}
