// İndirilmiş kitap metninde arama testi (LOM-103; K3): harekeli/harekesiz aynı sonuç, alıntı asıl
// yazımla, EPUB'dan bölüm metni.
import { crc32 } from "../library/zip";
import { epubChapterTexts, foldQuery, foldWithMap, htmlToText, searchBookTexts, type BookText } from "../openLibrary/textSearch";

let fails = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "✓" : "✗"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) fails++;
}

// ── Katlama haritası ──
{
  const src = "Sahîh-i  Buhârî";
  const f = foldWithMap(src);
  check("katlanmış metin", f.folded === "sahih i buhari", JSON.stringify(f.folded));
  check("harita asıl yeri gösterir", src[f.map[f.folded.indexOf("buhari")]] === "B");
  check("harita sonda asıl uzunluk", f.map[f.map.length - 1] === src.length);
  check("harekeler atılır", foldWithMap("صَحِيحٌ").folded === "صحيح");
  check("ayrışmış yazım (I + nokta) birleşir", foldWithMap("İstanbul").folded === "istanbul");
  check("arama katlaması", foldQuery("  Kitâbü'l-  ʿİlm ") === "kitabul ilm");
}

// ── Arama ──
const books: BookText[] = [
  {
    bookId: "b1",
    title: "صحيح البخاري",
    chapters: [
      { spine: 0, label: "كتاب بدء الوحي", text: "حَدَّثَنَا الْحُمَيْدِيُّ قَالَ: إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى." },
      { spine: 1, text: "كتاب الإيمان. بُنِيَ الإِسْلاَمُ عَلَى خَمْسٍ. إنما الأعمال بالنيات" },
    ],
  },
  {
    bookId: "b2",
    title: "İntibah",
    chapters: [{ spine: 0, label: "Birinci Bölüm", text: "Ali Bey İstanbul'un Çamlıca tepesinde, baharın ilk günlerinde gezmeye çıkmıştı. İSTANBUL güzeldi." }],
  },
];

const ar = searchBookTexts(books, "انما الاعمال بالنيات");
check("harekesiz arama harekeli metni bulur", ar.length === 2 && ar[0].bookId === "b1" && ar[0].spine === 0, JSON.stringify(ar.map((h) => h.spine)));
check("alıntı asıl (harekeli) yazımla", ar[0].match === "إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ", ar[0].match);
check("alıntının sonundaki hareke kopmaz", ar[0].match.endsWith("ِ"));
check("bölüm adı sonuçta", ar[0].label === "كتاب بدء الوحي");
check("başlangıç/bitiş asıl metne göre", books[0].chapters[0].text.slice(ar[0].start, ar[0].end) === ar[0].match);
const harekeli = searchBookTexts(books, "إِنَّمَا الأَعْمَالُ");
check("harekeli arama aynı sonucu verir", JSON.stringify(harekeli.map((h) => [h.bookId, h.spine, h.start])) === JSON.stringify(searchBookTexts(books, "انما الاعمال").map((h) => [h.bookId, h.spine, h.start])));

const tr = searchBookTexts(books, "istanbul");
check("Türkçe büyük/küçük ve İ/i", tr.length === 2 && tr.every((h) => h.bookId === "b2"));
check("Türkçe alıntı asıl yazımla", tr[0].match === "İstanbul" && tr[1].match === "İSTANBUL");
const cam = searchBookTexts(books, "camlica tepesi");
check("aksansız arama", cam.length === 1 && cam[0].match === "Çamlıca tepesi");
check("alıntıda öncesi ve sonrası", cam[0].before.includes("İstanbul'un") && cam[0].after.length > 0);
check("bulunmayan söz", searchBookTexts(books, "yokyok").length === 0);
check("tek harf aranmaz", searchBookTexts(books, "a").length === 0 && searchBookTexts(books, "  ").length === 0);
check("kitap başına sınır", searchBookTexts(books, "ال", { perBook: 2 }).filter((h) => h.bookId === "b1").length === 2);
check("toplam sınır", searchBookTexts(books, "ال", { limit: 3 }).length === 3);
{
  const long = "kelime ".repeat(50) + "ARANAN söz " + "sonra ".repeat(50);
  const h = searchBookTexts([{ bookId: "x", title: "x", chapters: [{ spine: 0, text: long }] }], "aranan", { context: 20 })[0];
  check("uzun metinde alıntı kısaltılır", h.before.startsWith("…") && h.after.endsWith("…") && h.before.length < 30);
  check("alıntı kelime ortasından kesilmez", h.before.startsWith("…kelime ") && h.after.startsWith(" söz"));
}

// ── EPUB'dan metin ──
check("HTML → metin", htmlToText("<html><head><title>X</title><style>p{}</style></head><body><h1>Başlık</h1><p>Bir &amp; iki</p><script>x()</script><p>üç</p></body></html>") === "Başlık\nBir & iki\nüç");

/** En küçük ZIP (sıkıştırmasız). */
function storedZip(files: Record<string, string>): Uint8Array {
  const enc = new TextEncoder();
  const out: number[] = [];
  const cd: number[] = [];
  const w16 = (a: number[], v: number) => a.push(v & 0xff, (v >>> 8) & 0xff);
  const w32 = (a: number[], v: number) => a.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  let n = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = enc.encode(content);
    const nb = enc.encode(name);
    const off = out.length;
    const head = (a: number[], central: boolean) => {
      w32(a, central ? 0x02014b50 : 0x04034b50);
      if (central) w16(a, 20);
      w16(a, 20);
      w16(a, 0x800);
      w16(a, 0);
      w32(a, 0);
      w32(a, crc32(data));
      w32(a, data.length);
      w32(a, data.length);
      w16(a, nb.length);
      w16(a, 0);
      if (central) {
        w16(a, 0);
        w16(a, 0);
        w16(a, 0);
        w32(a, 0);
        w32(a, off);
      }
      a.push(...nb);
    };
    head(out, false);
    out.push(...data);
    head(cd, true);
    n++;
  }
  const cdOff = out.length;
  out.push(...cd);
  const end: number[] = [];
  w32(end, 0x06054b50);
  w16(end, 0);
  w16(end, 0);
  w16(end, n);
  w16(end, n);
  w32(end, cd.length);
  w32(end, cdOff);
  w16(end, 0);
  out.push(...end);
  return new Uint8Array(out);
}

const epub = storedZip({
  mimetype: "application/epub+zip",
  "META-INF/container.xml":
    '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  "OEBPS/content.opf": `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">x</dc:identifier><dc:title>كتاب</dc:title><dc:language>ar</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="c2.xhtml" media-type="application/xhtml+xml"/></manifest><spine page-progression-direction="rtl"><itemref idref="c1"/><itemref idref="c2"/></spine></package>`,
  "OEBPS/nav.xhtml": `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="c1.xhtml">الباب الأول</a></li><li><a href="c2.xhtml">الباب الثاني</a></li></ol></nav></body></html>`,
  "OEBPS/c1.xhtml": `<html xmlns="http://www.w3.org/1999/xhtml" dir="rtl"><head><title>١</title></head><body><p>بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ</p></body></html>`,
  "OEBPS/c2.xhtml": `<html xmlns="http://www.w3.org/1999/xhtml" dir="rtl"><body><p>طَلَبُ الْعِلْمِ فَرِيضَةٌ</p></body></html>`,
});
{
  const chapters = epubChapterTexts(epub);
  check("EPUB bölümleri okuma sırasıyla", chapters.length === 2 && chapters[0].spine === 0 && chapters[1].spine === 1, JSON.stringify(chapters.map((c) => c.spine)));
  check("bölüm adı içindekilerden", chapters[0].label === "الباب الأول" && chapters[1].label === "الباب الثاني");
  check("başlık etiketi metne girmez", !chapters[0].text.includes("١"));
  const hits = searchBookTexts([{ bookId: "e", title: "كتاب", chapters }], "طلب العلم");
  check("EPUB metninde harekesiz arama", hits.length === 1 && hits[0].spine === 1 && hits[0].match === "طَلَبُ الْعِلْمِ", hits[0]?.match);
}

if (fails) {
  console.error(`\n${fails} kontrol başarısız`);
  process.exit(1);
}
console.log("\nKitap metninde arama: tüm kontroller geçti");
