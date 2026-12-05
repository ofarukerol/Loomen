// Katalog kitabından rafa (LOM-103) — saf. İndirme isteğini kurar, Rust'ın sonucunu denetler ve
// kütüphane kaydını kaynak/lisans bilgisiyle üretir.
//
// Rafa yalnız denetimden geçen dosya girer (K4): kimlik özetin ilk 16 hanesi, boyut katalogdaki
// boyut ve dosya adı okuyucunun aradığı ad (`bookFileName`) olmalı. Rust zaten boyutu ve SHA-256'yı
// doğrular; burada ikinci kez bakılır ki tutarsız bir sonuç sessizce okunamayan bir kitap bırakmasın.

import { bookFileName, bookIdFromHash, newBook } from "../library/model";
import type { Book, BookOrigin } from "../library/types";
import { authorName, categoryName, sourceName, type CatalogIndex } from "./catalog";
import type { CatalogBook, DownloadRequest, DownloadResult } from "./types";

/** Kitap sayfasında gösterilecek kaynak ve lisans; kayda da bu yazılır. */
export function originOf(idx: CatalogIndex, b: CatalogBook): BookOrigin {
  const o: BookOrigin = {
    kind: "open-library",
    key: b.key,
    source: b.source,
    sourceName: sourceName(idx, b),
    license: { id: b.license.id, name: b.license.name, evidenceUrl: b.license.evidenceUrl },
    snapshot: idx.catalog.snapshot,
  };
  const cat = categoryName(idx, b);
  if (cat) o.category = cat;
  if (b.language) o.language = b.language;
  return o;
}

/** Rust `open_library_download` için istek: yalnız göreli yol, boyut, özet ve biçim. */
export function downloadRequestOf(b: Pick<CatalogBook, "file" | "format">): DownloadRequest {
  return { path: b.file.path, size: b.file.size, sha256: b.file.sha256, format: b.format };
}

/** Okuyucunun bu kitabı uygulama klasöründe arayacağı ad. */
export function libraryFileOf(b: Pick<CatalogBook, "file" | "format">): string {
  return bookFileName({ hash: b.file.sha256, format: b.format });
}

export type DownloadCheck =
  | { ok: true }
  | { ok: false; reason: "invalid" | "cancelled" | "id" | "size" | "file-name" };

/** İndirme sonucunu denetle; tutmazsa kitap rafa eklenmez. */
export function checkDownload(b: Pick<CatalogBook, "file" | "format">, r: DownloadResult | null | undefined): DownloadCheck {
  if (!r || typeof r !== "object") return { ok: false, reason: "invalid" };
  if (r.cancelled) return { ok: false, reason: "cancelled" };
  if (r.id !== bookIdFromHash(b.file.sha256)) return { ok: false, reason: "id" };
  if (r.size !== b.file.size) return { ok: false, reason: "size" };
  if (r.file !== libraryFileOf(b)) return { ok: false, reason: "file-name" };
  return { ok: true };
}

/** Kayıttaki "asıl dosya adı": başlık + biçim (yol ayırıcısı ve denetim karakteri atılır). */
export function suggestedFileName(b: Pick<CatalogBook, "title" | "format">): string {
  const base = b.title
    .replace(/[\u0000-\u001F\u007F/\\:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120)
    .replace(/^[.\s]+/, "")
    .trim();
  return `${base || "kitap"}.${b.format}`;
}

/** İnen kitabın kütüphane kaydı (okunacak durumunda, çizimsiz). */
export function bookFromCatalog(idx: CatalogIndex, b: CatalogBook, notePath: string, now: number): Book {
  const book = newBook(
    { hash: b.file.sha256, size: b.file.size, fileName: suggestedFileName(b), format: b.format, notePath, title: b.title },
    now,
  );
  const author = authorName(idx, b);
  if (author) book.author = author;
  book.origin = originOf(idx, b);
  return book;
}
