// Açık Kitaplık araması testi (LOM-103; K3): ad/yazar araması, Arapça sadeleştirme, süzgeçler, sayfa.
import { indexCatalog, parseCatalog } from "../openLibrary/catalog";
import {
  UNKNOWN_PERIOD,
  bookPeriod,
  catalogFacets,
  comparePeriods,
  foldOpen,
  periodCentury,
  periodOf,
  searchAll,
  searchCatalog,
  searchTokens,
} from "../openLibrary/search";

let fails = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "✓" : "✗"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) fails++;
}
const sha = (n: number) => n.toString(16).padStart(64, "0");
let seq = 0;
const book = (key: string, title: string, authorId: string | null, category: string | null, language: string) => {
  const n = ++seq;
  return {
    key,
    title,
    authorId,
    category,
    language,
    source: key.split(":")[0],
    format: "epub",
    license: { id: "public-domain", name: "Kamu malı", evidenceUrl: `https://example.org/l/${n}` },
    file: { path: `books/snapshots/s1/${key.split(":")[0]}/public/${n}.epub`, size: 1000 * n, sha256: sha(n) },
    cover: null,
  };
};

const raw = {
  version: 1,
  region: "TR",
  snapshot: "s1",
  sources: [
    { id: "openiti", name: "OpenITI" },
    { id: "gutenberg", name: "Project Gutenberg" },
  ],
  categories: [
    {
      id: "islami",
      name: "İslami Eserler",
      children: [
        { id: "hadis", name: "Hadis" },
        { id: "tefsir", name: "Tefsir" },
      ],
    },
    { id: "edebiyat", name: "Edebiyat" },
  ],
  authors: [
    { id: "buhari", name: "İmam Buhârî", variants: ["محمد بن إسماعيل البخاري", "al-Bukhārī"], deathYear: 870 },
    { id: "muslim", name: "Müslim", variants: ["مسلم بن الحجاج"], deathYear: 875 },
    { id: "taberi", name: "Taberî", variants: ["الطبري"], deathYear: 923 },
    { id: "namik", name: "Namık Kemal", variants: [], deathYear: 1888 },
    { id: "anon", name: "Bilinmeyen", variants: [], deathYear: null },
  ],
  books: [
    book("openiti:bukhari", "Sahîh-i Buhârî", "buhari", "hadis", "ar"),
    book("openiti:bukhari-ar", "صَحِيحُ البُخَارِيّ", "buhari", "hadis", "ar"),
    book("openiti:adab", "el-Edebü'l-müfred", "buhari", "hadis", "ar"),
    book("openiti:muslim", "Sahîh-i Müslim", "muslim", "hadis", "ar"),
    book("openiti:tabari", "Câmiu'l-beyân", "taberi", "tefsir", "ar"),
    book("gutenberg:intibah", "İntibah", "namik", "edebiyat", "tr"),
    book("gutenberg:vatan", "Vatan yahut Silistre", "namik", "edebiyat", "tr"),
    book("gutenberg:anon", "Eski Bir Risale", "anon", null, ""),
  ],
};
const parsed = parseCatalog(JSON.stringify(raw));
check("deneme listesi okunur", parsed.ok, parsed.ok ? "" : parsed.detail);
if (!parsed.ok) process.exit(1);
const idx = indexCatalog(parsed.catalog);
const keys = (q: Parameters<typeof searchAll>[1]) => searchAll(idx, q).map((b) => b.key);

// ── Katlama ──
check("aksan: Buhârî = buhari", foldOpen("Buhârî") === "buhari");
check("Türkçe i: İntibah = intibah", foldOpen("İntibah") === "intibah");
check("hareke atılır", foldOpen("صَحِيحُ") === "صحيح");
check("hemzeli elif düz elife iner", foldOpen("إسماعيل") === foldOpen("اسماعيل") && foldOpen("أحمد") === "احمد");
check("vasıl elifi (ٱ) ve medli elif (آ)", foldOpen("ٱلله") === "الله" && foldOpen("آمن") === "امن");
check("elif maksure ve te merbuta", foldOpen("موسى") === "موسي" && foldOpen("رسالة") === "رساله");
check("tatvil atılır", foldOpen("كـتـاب") === "كتاب");
check("ayın/hemze işareti kelimeyi bölmez", JSON.stringify(searchTokens("al-Bukhārī Edebü'l-müfred")) === JSON.stringify(["al", "bukhari", "edebul", "mufred"]));
check("Arapça rakam", foldOpen("١٢٣") === "123");

// ── Ad ve yazar araması ──
const buhari = keys({ text: "Buhârî" });
check("\"Buhârî\" → Sahîh-i Buhârî ilk sırada", buhari[0] === "openiti:bukhari", buhari.join(","));
check("\"Buhârî\" yazarın öbür eserlerini de bulur", buhari.includes("openiti:adab"));
check("aksansız \"buhari\" aynı sonucu verir", JSON.stringify(keys({ text: "buhari" })) === JSON.stringify(buhari));
check("\"Sahih Buhari\" → Sahîh-i Buhârî ilk", keys({ text: "Sahih Buhari" })[0] === "openiti:bukhari");
check("\"sahih\" iki Sahîh'i de bulur", ["openiti:bukhari", "openiti:muslim"].every((k) => keys({ text: "sahih" }).includes(k)));
check("harekesiz Arapça arama harekeli başlığı bulur", keys({ text: "صحيح البخاري" })[0] === "openiti:bukhari-ar");
check("harekeli arama da bulur", keys({ text: "صَحِيح" }).includes("openiti:bukhari-ar"));
check("yazarın Arapça adıyla", keys({ text: "البخاري" }).includes("openiti:bukhari"));
check("çeviri yazıyla (al-Bukhari)", keys({ text: "al-Bukhari" }).includes("openiti:bukhari"));
check("kelime başı: \"inti\" → İntibah", keys({ text: "inti" })[0] === "gutenberg:intibah");
check("bütün kelimeler eşleşmeli", keys({ text: "buhari vatan" }).length === 0);
check("eşleşmeyen arama boş", keys({ text: "zzzz" }).length === 0);
check("boş arama hepsini (ada göre) verir", keys({ text: "  " }).length === raw.books.length);

// ── Süzgeçler ──
check("kategori: hadis", keys({ category: "hadis" }).length === 4);
check("üst kategori alt kategorileri kapsar", keys({ category: "islami" }).length === 5);
check("bilinmeyen kategori boş", keys({ category: "yok" }).length === 0);
check("dil: tr", JSON.stringify(keys({ language: "tr" }).sort()) === JSON.stringify(["gutenberg:intibah", "gutenberg:vatan"]));
check("dil: bilinmeyen (\"\")", JSON.stringify(keys({ language: "" })) === JSON.stringify(["gutenberg:anon"]));
check("kaynak: gutenberg", keys({ source: "gutenberg" }).length === 3);
check("dönem: 9. yüzyıl", keys({ period: "c9" }).length === 4);
check("dönem: bilinmiyor", JSON.stringify(keys({ period: UNKNOWN_PERIOD })) === JSON.stringify(["gutenberg:anon"]));
check("yazar süzgeci", keys({ authorId: "namik" }).length === 2);
check("arama + süzgeç birlikte", JSON.stringify(keys({ text: "sahih", category: "hadis", period: "c9" }).sort()) === JSON.stringify(["openiti:bukhari", "openiti:muslim"]));

// ── Dönem ──
check("870 → c9", periodOf(870) === "c9");
check("900 → c9, 901 → c10", periodOf(900) === "c9" && periodOf(901) === "c10");
check("MÖ 399 → c-4", periodOf(-399) === "c-4");
check("bilinmiyor", periodOf(null) === UNKNOWN_PERIOD && periodCentury(UNKNOWN_PERIOD) === null);
check("dönem sırası: eski → yeni, bilinmiyor sonda", JSON.stringify(["unknown", "c19", "c-4", "c9"].sort(comparePeriods)) === JSON.stringify(["c-4", "c9", "c19", "unknown"]));
check("kitabın dönemi", bookPeriod(idx, idx.byKey.get("openiti:tabari")!) === "c10");

// ── Sayfalama ──
{
  const p0 = searchCatalog(idx, { pageSize: 3 });
  check("sayfa: ilk sayfa 3 kitap", p0.items.length === 3 && p0.total === 8 && p0.pageCount === 3);
  const p2 = searchCatalog(idx, { pageSize: 3, page: 2 });
  check("son sayfa kalanı verir", p2.items.length === 2 && p2.page === 2);
  const over = searchCatalog(idx, { pageSize: 3, page: 99 });
  check("taşan sayfa son sayfaya çekilir", over.page === 2);
  const all = [0, 1, 2].flatMap((page) => searchCatalog(idx, { pageSize: 3, page }).items.map((b) => b.key));
  check("sayfalar çakışmaz, hepsini kapsar", new Set(all).size === 8);
  const empty = searchCatalog(idx, { text: "zzzz" });
  check("sonuçsuz arama tek boş sayfa", empty.total === 0 && empty.pageCount === 1 && empty.items.length === 0);
  check("sayfa boyu sınırlı", searchCatalog(idx, { pageSize: 10_000 }).pageSize === 200);
}

// ── Süzgeç sayıları ──
{
  const f = catalogFacets(idx, { category: "hadis" });
  check("seçili kategori öteki kategorileri saymayı engellemez", f.categories.get("edebiyat") === 2);
  check("üst kategori sayısı alt kategorileri toplar", f.categories.get("islami") === 5);
  check("dil sayısı kategori süzgecine uyar", f.languages.get("ar") === 4 && !f.languages.has("tr"));
  check("arama süzgeç sayılarına uyar", catalogFacets(idx, { text: "namık" }).sources.get("gutenberg") === 2);
}

if (fails) {
  console.error(`\n${fails} kontrol başarısız`);
  process.exit(1);
}
console.log("\nAçık Kitaplık araması: tüm kontroller geçti");
