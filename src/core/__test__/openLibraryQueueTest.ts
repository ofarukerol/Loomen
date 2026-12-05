// Toplu seçim ve indirme kuyruğu testi (LOM-103; K5): sayı ve boyut önceden, durdur/sürdür,
// inmiş kitap yeniden inmez, yeniden açılışta kendiliğinden ağa çıkılmaz.
import { indexCatalog, parseCatalog } from "../openLibrary/catalog";
import { formatBytes, isOnShelf, planDownload } from "../openLibrary/plan";
import {
  activeItem,
  createQueue,
  decodeQueue,
  encodeQueue,
  nextItem,
  queueProgress,
  queueReduce,
  type DownloadQueue,
  type QueueEvent,
} from "../openLibrary/queue";

let fails = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "✓" : "✗"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) fails++;
}
/** Ayırt edici özet: ilk 16 hane (raf kimliği) de kitaba göre değişir. */
const sha = (n: number) => n.toString(16).repeat(64).slice(0, 64);
const book = (n: number, authorId: string, category: string) => ({
  key: `openiti:k${n}`,
  title: `Kitap ${n}`,
  authorId,
  category,
  language: "ar",
  source: "openiti",
  format: "epub",
  license: { id: "public-domain", name: "Kamu malı", evidenceUrl: "https://example.org/l" },
  file: { path: `books/s1/openiti/public/k${n}.epub`, size: n * 1_000_000, sha256: sha(n) },
  cover: null,
});
const parsed = parseCatalog({
  version: 1,
  region: "TR",
  snapshot: "s1",
  sources: [{ id: "openiti", name: "OpenITI" }],
  categories: [{ id: "islami", name: "İslami", children: [{ id: "hadis", name: "Hadis" }, { id: "fikih", name: "Fıkıh" }] }],
  authors: [
    { id: "buhari", name: "Buhârî", variants: [], deathYear: 870 },
    { id: "serahsi", name: "Serahsî", variants: [], deathYear: 1090 },
  ],
  books: [book(1, "buhari", "hadis"), book(2, "buhari", "hadis"), book(3, "buhari", "fikih"), book(4, "serahsi", "fikih"), book(5, "serahsi", "hadis")],
});
if (!parsed.ok) {
  console.error("deneme listesi okunamadı", parsed.detail);
  process.exit(1);
}
const idx = indexCatalog(parsed.catalog);

// ── Plan: sayı ve boyut ──
const cat = planDownload(idx, { kind: "category", categoryId: "hadis" });
check("kategori planı: 3 kitap", cat.count === 3 && cat.books.every((b) => b.category === "hadis"));
check("kategori planı: toplam boyut", cat.totalBytes === 8_000_000);
check("üst kategori bütün alt kategorileri kapsar", planDownload(idx, { kind: "category", categoryId: "islami" }).count === 5);
const au = planDownload(idx, { kind: "author", authorId: "buhari" });
check("yazar planı: bütün eserleri", au.count === 3 && au.totalBytes === 6_000_000);
check("tek kitap planı", planDownload(idx, { kind: "book", key: "openiti:k4" }).totalBytes === 4_000_000);
check("bilinmeyen hedef boş plan", planDownload(idx, { kind: "author", authorId: "yok" }).count === 0 && planDownload(idx, { kind: "book", key: "x:y" }).count === 0);
const shelf = new Set([sha(1), sha(5).slice(0, 16)]);
const partial = planDownload(idx, { kind: "category", categoryId: "hadis" }, shelf);
check("rafta olan kitap (özet ya da kimlik) inmez", partial.count === 1 && partial.onShelf.length === 2 && partial.books[0].key === "openiti:k2");
check("boyuta rafta olanlar girmez", partial.totalBytes === 2_000_000);
check("isOnShelf", isOnShelf(idx.byKey.get("openiti:k1")!, shelf) && !isOnShelf(idx.byKey.get("openiti:k2")!, shelf));

check("boyut biçimi", formatBytes(0) === "0 B" && formatBytes(1536) === "1,5 KB" && formatBytes(8_000_000) === "7,6 MB");
check("boyut biçimi (İngilizce)", formatBytes(1536, "en") === "1.5 KB");
check("büyük boyut", formatBytes(5 * 1024 ** 3) === "5 GB");

// ── Kuyruk ──
let t = 1000;
let q: DownloadQueue = createQueue(idx, cat, "q1", t);
const step = (ev: QueueEvent) => (q = queueReduce(q, ev, ++t));
check("yeni kuyruk çalışır durumda", q.status === "running" && q.items.every((i) => i.state === "pending"));
check("kuyruk öğesinde kaynak ve lisans", q.items[0].origin.sourceName === "OpenITI" && q.items[0].origin.license.id === "public-domain");
check("kuyruk öğesinde yazar adı", q.items[0].author === "Buhârî");
check("boş planın kuyruğu bitmiş", createQueue(idx, { ...cat, books: [] }, "q0", 1).status === "done");

const first = nextItem(q)!;
check("sıradaki ilk bekleyen", first.key === cat.books[0].key);
step({ type: "started", key: first.key });
check("inen kitap", activeItem(q)?.key === first.key && q.items[0].attempts === 1);
check("aynı anda tek indirme", nextItem(q) === null);
const before = q;
step({ type: "started", key: q.items[1].key });
check("ikinci başlatma yok sayılır (aynı nesne)", q === before);
step({ type: "progress", key: first.key, received: 400_000 });
check("ilerleme yazılır", q.items[0].received === 400_000);
step({ type: "progress", key: first.key, received: 99_000_000 });
check("ilerleme boyutu aşmaz", q.items[0].received === q.items[0].file.size);
step({ type: "progress", key: first.key, received: 500_000 });
step({ type: "finished", key: first.key });
check("biten kitap tamam", q.items[0].state === "done" && q.items[0].received === q.items[0].file.size);

// Durdur → inmekte olan bekliyor'a döner, yarım bayt korunur; sürdür → kaldığı yerden.
const second = nextItem(q)!;
step({ type: "started", key: second.key });
step({ type: "progress", key: second.key, received: 700_000 });
step({ type: "pause" });
check("durdurunca kuyruk durdu", q.status === "paused");
check("durdurunca inen kitap bekliyor, yarım bayt korunur", q.items[1].state === "pending" && q.items[1].received === 700_000);
check("durmuş kuyrukta sıradaki yok (ağa çıkılmaz)", nextItem(q) === null);
step({ type: "cancelled", key: second.key });
check("Rust'tan gelen geç 'durduruldu' yok sayılır", q.items[1].state === "pending");
step({ type: "resume" });
check("sürdürünce çalışır", q.status === "running");
check("sürdürünce inmiş kitap yeniden inmez", nextItem(q)?.key === second.key && q.items[0].state === "done");

// Rust iptali (kullanıcı şeritten durdurdu) → kuyruk durur.
step({ type: "started", key: second.key });
check("ikinci deneme sayılır", q.items[1].attempts === 2);
step({ type: "cancelled", key: second.key });
check("iptal edilen kitap bekliyor, kuyruk durdu", q.items[1].state === "pending" && q.status === "paused");
step({ type: "resume" });

// Hata → sıradakine geçilir; yeniden dene.
step({ type: "started", key: second.key });
step({ type: "failed", key: second.key, error: "Bağlantı koptu" });
check("başarısız kitap işaretlenir", q.items[1].state === "failed" && q.items[1].error === "Bağlantı koptu");
check("hata sonrası sıradakine geçilir", nextItem(q)?.key === q.items[2].key);
const third = nextItem(q)!;
step({ type: "started", key: third.key });
step({ type: "finished", key: third.key });
check("açık iş kalmayınca kuyruk biter", q.status === "done");
let p = queueProgress(q);
check("ilerleme özeti", p.total === 3 && p.done === 2 && p.failed === 1 && p.pending === 0);
step({ type: "retry" });
check("yeniden dene: başarısız bekliyor'a, kuyruk çalışır", q.items[1].state === "pending" && q.items[1].error === undefined && q.status === "running");
step({ type: "started", key: second.key });
step({ type: "finished", key: second.key });
p = queueProgress(q);
check("hepsi indi", q.status === "done" && p.done === 3 && p.fraction === 1 && p.bytesDone === p.bytesTotal);
check("bitmiş kuyrukta sürdür/durdur etkisiz", queueReduce(q, { type: "resume" }, 1) === q && queueReduce(q, { type: "pause" }, 1) === q);
check("bilinmeyen kitap olayı yok sayılır", queueReduce(q, { type: "finished", key: "x:y" }, 1) === q);

// ── Saklama ve yeniden açılış ──
{
  let r = createQueue(idx, cat, "q2", 5);
  r = queueReduce(r, { type: "started", key: r.items[0].key }, 6);
  r = queueReduce(r, { type: "finished", key: r.items[0].key }, 7);
  r = queueReduce(r, { type: "started", key: r.items[1].key }, 8);
  r = queueReduce(r, { type: "progress", key: r.items[1].key, received: 123 }, 9);
  const text = encodeQueue(r);
  check("saklama kararlı", text === encodeQueue(r));
  const back = decodeQueue(text)!;
  check("yeniden açılışta kuyruk okunur", !!back && back.items.length === 3);
  check("yeniden açılışta kendiliğinden sürmez (durduruldu)", back.status === "paused" && nextItem(back) === null);
  check("yeniden açılışta inen kitap bekliyor, yarım bayt korunur", back.items[1].state === "pending" && back.items[1].received === 123);
  check("inmiş kitap inmiş kalır", back.items[0].state === "done");
  check("kaynak/lisans saklanır", JSON.stringify(back.items[0].origin) === JSON.stringify(r.items[0].origin));
  const resumed = queueReduce(back, { type: "resume" }, 10);
  check("sürdürünce yarım kalan kitaptan devam", nextItem(resumed)?.key === r.items[1].key);
  check("bozuk metin null", decodeQueue("{") === null && decodeQueue("") === null && decodeQueue(null) === null);
  const bad = JSON.parse(text);
  bad.items[0].file.path = "../../x.epub";
  check("yol kaçıran kayıt okunmaz", decodeQueue(JSON.stringify(bad)) === null);
  const bad2 = JSON.parse(text);
  bad2.items[0].origin.license.evidenceUrl = "javascript:alert(1)";
  check("bozuk lisans kanıtlı kayıt okunmaz", decodeQueue(JSON.stringify(bad2)) === null);
  const bad3 = JSON.parse(text);
  bad3.v = 2;
  check("bilinmeyen sürüm okunmaz", decodeQueue(JSON.stringify(bad3)) === null);
  const allDone = JSON.parse(encodeQueue(q));
  check("bitmiş kuyruk bitmiş okunur", decodeQueue(JSON.stringify(allDone))?.status === "done");
}

if (fails) {
  console.error(`\n${fails} kontrol başarısız`);
  process.exit(1);
}
console.log("\nToplu seçim ve indirme kuyruğu: tüm kontroller geçti");
