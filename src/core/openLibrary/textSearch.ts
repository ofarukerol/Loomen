// İndirilmiş kitapların metninde arama (LOM-103) — saf. Ağ yok: yalnız cihazdaki kitaplar aranır
// (indirilmemiş kitabın metni yoktur; onun için ayrı dizin gerekir, kapsam dışı).
//
// Metin karakter karakter katlanır (search.ts `foldOpen`: Türkçe katlama, aksan ve hareke atma) ve
// her katlanmış karakterin asıl metindeki yeri tutulur; böylece alıntı asıl yazımla (harekeli)
// gösterilir. Harf ve rakam dışındaki her şey tek boşluğa iner: "Sahîh-i  Buhârî" ile
// "sahih i buhari" eşleşir.

import { chapterTitle, decodeEntities, parseEpub } from "../library/epub";
import { readZip } from "../library/zip";
import { foldOpen } from "./search";

export interface BookTextChapter {
  /** EPUB okuma sırası (PDF'te sayfa - 1). */
  spine: number;
  label?: string;
  text: string;
}

export interface BookText {
  bookId: string;
  title: string;
  chapters: BookTextChapter[];
}

export interface TextHit {
  bookId: string;
  title: string;
  spine: number;
  label?: string;
  /** Eşleşmenin asıl metindeki başı ve sonu ([start, end)). */
  start: number;
  end: number;
  /** Alıntı: öncesi, eşleşen kısım (asıl yazımla), sonrası. */
  before: string;
  match: string;
  after: string;
}

export interface FoldedText {
  folded: string;
  /** folded[i] → asıl metindeki UTF-16 konumu; sonda asıl uzunluk. */
  map: number[];
}

const WORD = /[\p{L}\p{N}]/u;
const charCache = new Map<string, string>();
function foldChar(ch: string): string {
  let f = charCache.get(ch);
  if (f === undefined) {
    f = [...foldOpen(ch)].map((c) => (WORD.test(c) ? c : " ")).join("");
    if (charCache.size < 4096) charCache.set(ch, f);
  }
  return f;
}

/** Metni arama için katla; her katlanmış karakterin asıl yerini tut. */
export function foldWithMap(text: string): FoldedText {
  const out: string[] = [];
  const map: number[] = [];
  let space = true; // baştaki boşluk atılsın
  let i = 0;
  for (const ch of text) {
    for (const c of foldChar(ch)) {
      if (c === " ") {
        if (space) continue;
        space = true;
      } else space = false;
      out.push(c);
      map.push(i);
    }
    i += ch.length;
  }
  map.push(text.length);
  return { folded: out.join(""), map };
}

/** Asıl metinde eşleşmenin sonu: son harf + ona bağlı harekeler/birleşen işaretler. */
function endOf(text: string, last: number): number {
  let end = last + (text.codePointAt(last)! > 0xffff ? 2 : 1);
  while (end < text.length && /\p{M}/u.test(text[end])) end++;
  return end;
}

/** Aramanın katlanmış hâli (baş ve sondaki boşluk atılır). */
export function foldQuery(q: string): string {
  return foldWithMap(q).folded.trim();
}

const foldedCache = new WeakMap<BookTextChapter, FoldedText>();
function foldedOf(ch: BookTextChapter): FoldedText {
  let f = foldedCache.get(ch);
  if (!f) {
    f = foldWithMap(ch.text);
    foldedCache.set(ch, f);
  }
  return f;
}

export interface TextSearchOptions {
  /** En çok kaç sonuç (varsayılan 100). */
  limit?: number;
  /** Kitap başına en çok kaç sonuç (varsayılan 5). */
  perBook?: number;
  /** Alıntıda eşleşmenin iki yanında kaç karakter (varsayılan 60). */
  context?: number;
}

/** Eşleşmenin alıntısı: kelime ortasından kesilmez, kesildiyse "…" konur. */
function snippet(text: string, start: number, end: number, context: number): Pick<TextHit, "before" | "match" | "after"> {
  let a = Math.max(0, start - context);
  let b = Math.min(text.length, end + context);
  if (a > 0) {
    const sp = text.indexOf(" ", a);
    if (sp >= 0 && sp < start) a = sp + 1;
  }
  if (b < text.length) {
    const sp = text.lastIndexOf(" ", b);
    if (sp > end) b = sp;
  }
  const squash = (s: string) => s.replace(/\s+/g, " ");
  return {
    before: (a > 0 ? "…" : "") + squash(text.slice(a, start)).trimStart(),
    match: squash(text.slice(start, end)),
    after: squash(text.slice(end, b)).trimEnd() + (b < text.length ? "…" : ""),
  };
}

/** Kitapların metninde ara. Boş arama ya da iki harften kısa arama sonuç vermez. */
export function searchBookTexts(books: readonly BookText[], query: string, opts: TextSearchOptions = {}): TextHit[] {
  const q = foldQuery(query);
  if ([...q.replace(/ /g, "")].length < 2) return [];
  const limit = Math.max(1, opts.limit ?? 100);
  const perBook = Math.max(1, opts.perBook ?? 5);
  const context = Math.max(0, opts.context ?? 60);
  const hits: TextHit[] = [];
  for (const book of books) {
    let inBook = 0;
    for (const ch of book.chapters) {
      if (inBook >= perBook) break;
      const { folded, map } = foldedOf(ch);
      for (let at = folded.indexOf(q); at >= 0 && inBook < perBook; at = folded.indexOf(q, at + q.length)) {
        const start = map[at];
        const end = endOf(ch.text, map[at + q.length - 1]);
        const hit: TextHit = { bookId: book.bookId, title: book.title, spine: ch.spine, start, end, ...snippet(ch.text, start, end, context) };
        if (ch.label) hit.label = ch.label;
        hits.push(hit);
        inBook++;
        if (hits.length >= limit) return hits;
      }
    }
  }
  return hits;
}

// ─── EPUB'dan düz metin ────────────────────────────────────────────────────────────

const BLOCK = /<\/?(p|div|h[1-6]|li|ul|ol|tr|td|th|blockquote|section|article|br|hr|dd|dt|pre|table|figure|figcaption)\b[^>]*>/gi;

/** XHTML bölümünün düz metni (başlık, betik ve stil atılır; bloklar satır olur). */
export function htmlToText(html: string): string {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(head|script|style)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(BLOCK, "\n")
    .replace(/<[^>]*>/g, "");
  return decodeEntities(body)
    .replace(/[ \t\r\f\v ]+/g, " ")
    .replace(/ ?\n[\s]*/g, "\n")
    .trim();
}

/**
 * EPUB baytlarından bölüm metinleri (okuma sırasıyla). Okunamayan bölüm atlanır; EPUB hiç
 * açılamıyorsa okuyucunun hatası (EpubError/ZipError) fırlar.
 */
export function epubChapterTexts(bytes: Uint8Array): BookTextChapter[] {
  const zip = readZip(bytes);
  const s = parseEpub(zip);
  const out: BookTextChapter[] = [];
  for (const item of s.spine) {
    let text: string;
    try {
      text = htmlToText(zip.readText(item.path));
    } catch {
      continue;
    }
    if (!text) continue;
    const ch: BookTextChapter = { spine: item.index, text };
    const label = chapterTitle(s, item.index);
    if (label) ch.label = label;
    out.push(ch);
  }
  return out;
}
