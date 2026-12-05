// Açık Kitaplık listesinin okunuşu ve ülke süzgeci testi (LOM-103; K2).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { authorName, categoryName, indexCatalog, isSafePath, parseCatalog, sourceName } from "../openLibrary/catalog";
import type { Catalog } from "../openLibrary/types";

let fails = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "✓" : "✗"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) fails++;
}

const exampleText = readFileSync(join(process.cwd(), "scripts/open-library/app-catalog.example.json"), "utf8");
const example = JSON.parse(exampleText) as Catalog;
const clone = (): Record<string, any> => JSON.parse(exampleText);
const rejects = (name: string, mutate: (c: Record<string, any>) => void, code = "shape") => {
  const c = clone();
  mutate(c);
  const r = parseCatalog(JSON.stringify(c));
  check(name, !r.ok && r.error === code, r.ok ? "kabul edildi" : `${r.error}: ${r.detail}`);
};

// ── Betiğin örnek listesi uygulamada okunur ──
const ok = parseCatalog(exampleText);
check("örnek liste (app-catalog.example.json) okunur", ok.ok, ok.ok ? "" : ok.detail);
if (ok.ok) {
  check("kitap sayısı korunur", ok.catalog.books.length === example.books.length);
  check("ülke TR", ok.catalog.region === "TR");
  check("lisans ve kanıt korunur", ok.catalog.books.every((b, i) => JSON.stringify(b.license) === JSON.stringify(example.books[i].license)));
  check("kapaksız kitap null kapakla gelir", ok.catalog.books.some((b) => b.cover === null));
  check("çözülmüş JSON da okunur", parseCatalog(example).ok);
}

// ── Ülke: TR onayı başka ülkeye, başka ülkenin listesi TR'ye geçmez ──
rejects("başka ülkenin (DE) listesi reddedilir", (c) => (c.region = "DE"), "region");
{
  const c = clone();
  c.region = "DE";
  const r = parseCatalog(JSON.stringify(c), "DE");
  check("DE listesi yalnız DE istenince okunur", r.ok);
  check("TR listesi DE için kabul edilmez", !parseCatalog(exampleText, "DE").ok);
}
rejects("toplu ülke kodu (\"*\") reddedilir", (c) => (c.region = "*"));

// ── Şüpheci okuma ──
check("JSON olmayan metin", (() => { const r = parseCatalog("<html>giriş</html>"); return !r.ok && r.error === "json"; })());
check("dizi kök reddedilir", !parseCatalog("[]").ok);
rejects("bilinmeyen sürüm", (c) => (c.version = 2), "version");
rejects("fazladan üst alan", (c) => (c.bucket = "gizli-depo"));
rejects("kitapta fazladan alan", (c) => (c.books[0].bucket = "gizli"));
rejects("kitapta eksik lisans", (c) => delete c.books[0].license);
rejects("lisans kanıtı https değil", (c) => (c.books[0].license.evidenceUrl = "http://example.org/x"));
rejects("lisans kimliği sade değil", (c) => (c.books[0].license.id = "CC BY"));
rejects("yol kaçırma (..)", (c) => (c.books[0].file.path = "books/../../etc/passwd.epub"));
rejects("mutlak yol", (c) => (c.books[0].file.path = "/books/x.epub"));
rejects("adres olarak yol", (c) => (c.books[0].file.path = "https://evil.example/x.epub"));
rejects("bozuk özet", (c) => (c.books[0].file.sha256 = "abc"));
rejects("sıfır boyut", (c) => (c.books[0].file.size = 0));
rejects("uzantı biçimle uyuşmuyor", (c) => (c.books[0].format = "pdf"));
rejects("okuyucunun açmadığı biçim", (c) => { c.books[0].format = "txt"; c.books[0].file.path = c.books[0].file.path.replace(/epub$/, "txt"); });
rejects("kapak svg olamaz", (c) => (c.books[0].cover.path = c.books[0].cover.path.replace(/jpg$/, "svg")));
rejects("listede olmayan yazar", (c) => (c.books[0].authorId = "yok"));
rejects("listede olmayan kategori", (c) => (c.books[0].category = "yok"));
rejects("anahtarın kaynağı alanla uyuşmuyor", (c) => (c.books[0].key = "openiti:ornek-1"));
rejects("tekrar eden kitap", (c) => c.books.push(JSON.parse(JSON.stringify(c.books[0]))));
rejects("tekrar eden kategori", (c) => c.categories.push({ id: "diger", name: "Yine" }));
rejects("boş alt kategori dizisi", (c) => (c.categories[1].children = []));
rejects("bozuk dil kodu", (c) => (c.books[0].language = "Türkçe"));
rejects("yazar vefat yılı metin", (c) => (c.authors[0].deathYear = "870"));
rejects("tek bozuk kitap bütün listeyi düşürür", (c) => (c.books[1].title = ""));

check("güvenli yol", isSafePath("books/snapshots/s1/openiti/public/a.epub"));
check("güvensiz yollar", !isSafePath("a//b") && !isSafePath("../a") && !isSafePath("a\\b") && !isSafePath(""));

// ── Dizin ──
if (ok.ok) {
  const idx = indexCatalog(ok.catalog);
  const hadis = idx.categories.get("islami-hadis-metinleri");
  check("alt kategorinin yolu", JSON.stringify(hadis?.path) === JSON.stringify(["İslami Eserler", "Hadis Metinleri"]));
  check("üst kategori alt kategoriyi kapsar", idx.categories.get("islami")?.ids.has("islami-hadis-metinleri") === true);
  const b = idx.byKey.get("openiti:ornek-2")!;
  check("yazar adı", authorName(idx, b) === "Kurgusal Muhaddis");
  check("kategori adı", categoryName(idx, b) === "Hadis Metinleri");
  check("kaynak adı", sourceName(idx, b) === "OpenITI");
}

if (fails) {
  console.error(`\n${fails} kontrol başarısız`);
  process.exit(1);
}
console.log("\nAçık Kitaplık listesi: tüm kontroller geçti");
