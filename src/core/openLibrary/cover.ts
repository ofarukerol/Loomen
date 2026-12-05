// Kapağı olmayan kitaba üretilmiş kapak (LOM-103) — saf, SVG metni.
//
// Keşfet uzak adresten kapak resmi GÖSTERMEZ (CSP img-src her https adresine izin verir; resim
// etiketi kullanıcı düğmeye basmadan ağa çıkardı). Kapak burada ad, yazar ve kategoriden üretilir:
// renk kategoriden (yoksa kitap anahtarından) türer, aynı kitap her seferinde aynı kapağı alır.
// SVG'de dış bağlantı, resim ya da betik yoktur; bütün metin XML kaçışından geçer.

export interface CoverInput {
  title: string;
  author?: string;
  /** Kategorinin görünen adı. */
  category?: string;
  /** Rengi sabitlemek için tohum (kitap anahtarı); yoksa başlık. */
  seed?: string;
}

export const COVER_WIDTH = 300;
export const COVER_HEIGHT = 450;

/** Koyu zemin + açık yazı çiftleri; hepsinde yazı/zemin karşıtlığı yüksektir. */
const PALETTE: readonly [string, string, string][] = [
  ["#1f3a5f", "#f4efe6", "#c9a227"],
  ["#4a1f2f", "#f6ece4", "#d9a05b"],
  ["#1d4a3a", "#eef3ea", "#b8c96b"],
  ["#3b2a5c", "#f1ecf7", "#c7a6e8"],
  ["#5a3417", "#f8efe2", "#e2b673"],
  ["#253238", "#eceff1", "#80cbc4"],
  ["#6b1d1d", "#fbeeee", "#f0b37e"],
  ["#2e3b1f", "#f3f2e7", "#d4c37a"],
];

/** FNV-1a 32 bit — renk seçimi için kararlı özet. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function escapeXml(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const RTL_RE = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
/** Metin sağdan sola yazılıyor mu (Arapça, İbranice, Farsça harfi varsa). */
export function isRtlText(s: string): boolean {
  return RTL_RE.test(s);
}

/**
 * Metni satırlara böl: kelimeler `max` karakteri aşmadan dizilir; çok uzun kelime bölünür.
 * Satır sayısı `lines`'ı aşarsa son satır "…" ile biter.
 */
export function wrapText(s: string, max: number, lines: number): string[] {
  const words = s.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let cur = "";
  for (let w of words) {
    while ([...w].length > max) {
      if (cur) {
        out.push(cur);
        cur = "";
      }
      const chars = [...w];
      out.push(chars.slice(0, max).join(""));
      w = chars.slice(max).join("");
    }
    if (!cur) cur = w;
    else if ([...cur].length + 1 + [...w].length <= max) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length <= lines) return out;
  const kept = out.slice(0, lines);
  const last = [...kept[lines - 1]];
  kept[lines - 1] = (last.length >= max ? last.slice(0, max - 1).join("") : last.join("")).replace(/\s+$/, "") + "…";
  return kept;
}

function textBlock(lines: string[], x: number, y: number, size: number, lineHeight: number, fill: string, weight: string): string {
  if (!lines.length) return "";
  const rtl = lines.some(isRtlText);
  const dir = rtl ? ' direction="rtl" unicode-bidi="embed"' : "";
  const spans = lines.map((l, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : lineHeight}">${escapeXml(l)}</tspan>`).join("");
  return `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}" text-anchor="middle"${dir}>${spans}</text>`;
}

/** Kapak SVG'si (300×450). Aynı girdi aynı metni üretir. */
export function generateCover(input: CoverInput): string {
  const title = input.title.trim() || "?";
  const [bg, fg, accent] = PALETTE[hash32(input.category || input.seed || title) % PALETTE.length];
  const shade = hash32(input.seed || title) % 3;
  const W = COVER_WIDTH;
  const H = COVER_HEIGHT;
  const cx = W / 2;
  // Uzun başlık daha küçük yazılır.
  const len = [...title].length;
  const size = len > 60 ? 22 : len > 30 ? 26 : 30;
  const perLine = Math.floor((W - 48) / (size * 0.55));
  const titleLines = wrapText(title, perLine, 6);
  const authorLines = input.author ? wrapText(input.author.trim(), 26, 2) : [];
  const catLines = input.category ? wrapText(input.category.trim().toLocaleUpperCase("tr"), 30, 1) : [];
  const titleY = 150 - ((titleLines.length - 1) * size * 1.2) / 2 + 40;
  const font = `font-family="Georgia, 'Times New Roman', 'Noto Naskh Arabic', serif"`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" ${font}>`,
    `<rect width="${W}" height="${H}" fill="${bg}"/>`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="${fg}" opacity="${(0.03 + shade * 0.02).toFixed(2)}"/>`,
    `<rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="${accent}" stroke-width="1.5"/>`,
    `<line x1="${cx - 40}" y1="${H - 120}" x2="${cx + 40}" y2="${H - 120}" stroke="${accent}" stroke-width="2"/>`,
    textBlock(catLines, cx, 52, 11, 14, accent, "600"),
    textBlock(titleLines, cx, Math.round(titleY), size, Math.round(size * 1.2), fg, "700"),
    textBlock(authorLines, cx, H - 88, 16, 20, fg, "400"),
    `</svg>`,
  ].join("");
}

/** Resim etiketinde kullanılacak veri adresi (ağa çıkmaz; CSP img-src `data:` izinli). */
export function coverDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
