// Açık Kitaplık toplu seçim (LOM-103) — saf. Tek kitap, bir yazarın bütün eserleri ya da bir
// kategorinin tamamı (alt kategoriler dahil) seçilir; indirme başlamadan önce kaç kitap ineceği ve
// ne kadar yer kaplayacağı buradan söylenir. Rafta zaten olan kitap (aynı dosya özeti) yeniden inmez.

import { bookIdFromHash } from "../library/model";
import type { CatalogIndex } from "./catalog";
import { searchAll } from "./search";
import type { CatalogBook } from "./types";

export type DownloadTarget =
  | { kind: "book"; key: string }
  | { kind: "author"; authorId: string }
  | { kind: "category"; categoryId: string };

export interface DownloadPlan {
  target: DownloadTarget;
  /** İnecek kitaplar (sıralı). */
  books: CatalogBook[];
  /** Rafta zaten olan kitaplar (inmez). */
  onShelf: CatalogBook[];
  /** İnecek kitap sayısı ve toplam bayt. */
  count: number;
  totalBytes: number;
}

/**
 * Rafta olup olmadığı dosya özetiyle anlaşılır: rafın kitap kimliği özetin ilk 16 hanesidir, bu
 * yüzden özet ya da kimlik kümesi verilebilir.
 */
export function isOnShelf(b: CatalogBook, shelf: ReadonlySet<string>): boolean {
  return shelf.has(b.file.sha256) || shelf.has(bookIdFromHash(b.file.sha256));
}

/** Hedefin kitaplarını seç ve boyutu hesapla. Bilinmeyen hedef boş plan verir. */
export function planDownload(idx: CatalogIndex, target: DownloadTarget, shelf: ReadonlySet<string> = new Set()): DownloadPlan {
  let picked: CatalogBook[];
  if (target.kind === "book") {
    const b = idx.byKey.get(target.key);
    picked = b ? [b] : [];
  } else if (target.kind === "author") {
    picked = idx.authors.has(target.authorId) ? searchAll(idx, { authorId: target.authorId }) : [];
  } else {
    picked = idx.categories.has(target.categoryId) ? searchAll(idx, { category: target.categoryId }) : [];
  }
  // Aynı dosya iki kayıtta geçerse bir kez iner (aynı kimliğe düşer).
  const seen = new Set<string>();
  const books: CatalogBook[] = [];
  const onShelf: CatalogBook[] = [];
  for (const b of picked) {
    if (isOnShelf(b, shelf)) onShelf.push(b);
    else if (!seen.has(b.file.sha256)) {
      seen.add(b.file.sha256);
      books.push(b);
    }
  }
  return { target, books, onShelf, count: books.length, totalBytes: books.reduce((n, b) => n + b.file.size, 0) };
}

const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** Bayt → okunur boyut ("1,5 MB"); dil biçimi Intl ile (varsayılan Türkçe). */
export function formatBytes(bytes: number, locale = "tr"): string {
  let v = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  let u = 0;
  while (v >= 1024 && u < UNITS.length - 1) {
    v /= 1024;
    u++;
  }
  const digits = u === 0 || v >= 100 ? 0 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(v)} ${UNITS[u]}`;
}
