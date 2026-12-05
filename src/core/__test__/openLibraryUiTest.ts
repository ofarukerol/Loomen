// Açık Kitaplık ekran ve kayıt denetimi (LOM-103; K1, K7): kaynak metni üzerinden.
//  - Ayar kapalıyken kitaplık komutu çağrılmaz; Rust komutlarını yalnız ağ kapısı (net.ts) çağırır.
//  - Keşfet açılınca kendiliğinden istek yok: liste ve indirme yalnız düğmeyle.
//  - Keşfet'te uzak adresli resim yok; kapak üretilmiş SVG (veri adresi).
//  - Üç dilde (tr, en, ar) aynı anahtarlar; kullanılan her anahtar çeviride var.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { periodLabel } from "../../screens/Library/Discover/labels";

let fails = 0;
let ran = 0;
function check(name: string, cond: boolean, detail = "") {
  ran++;
  console.log(`${cond ? "✓" : "✗"} ${name}${detail && !cond ? " — " + detail : ""}`);
  if (!cond) fails++;
}
function section(name: string) {
  console.log(`\n# ${name}`);
}

const root = process.cwd(); // run-tests depo kökünden koşturur
const src = (p: string) => readFileSync(join(root, p), "utf8");
/** Yorumları at (açıklamalardaki adres ve sözcükler denetimi şaşırtmasın). */
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
function walk(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
  });
}

const DISCOVER_DIR = "src/screens/Library/Discover";
const discoverFiles = walk(DISCOVER_DIR).filter((p) => /\.tsx?$/.test(p));
const discover = Object.fromEntries(discoverFiles.map((p) => [p, code(src(p))]));
const storeSrc = src("src/store/openLibraryStore.ts");
const olStore = code(storeSrc);
const app = src("src/store/useAppStore.ts");
const screen = src("src/screens/Library/LibraryScreen.tsx");
const card = src("src/screens/Library/BookCard.tsx");
const detail = src("src/screens/Modules/ModuleDetail.tsx");
const epubView = src("src/screens/Library/views/EpubView.tsx");

/** `name: (...) => {` ile başlayan eylemin gövdesi (sonraki eyleme kadar). */
function action(s: string, name: string): string {
  // Uygulama 4 boşluk girintili (arayüz tanımı 2 boşluk; o atlanır).
  const at = s.search(new RegExp(`\\n {4}${name}: (async )?\\(`));
  if (at < 0) return "";
  const rest = s.slice(at + 1);
  const next = rest.slice(1).search(/\n {4}[a-zA-Z]+: (async )?\(/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

section("Ayar kapalıyken çağrı yok (K1)");
check("Discover klasörü var ve dosyaları okunur", discoverFiles.length >= 6, discoverFiles.join(", "));
check("Ağ kapısı her çağrıda izni sorar", /const net = createOpenLibraryNet\(openLibraryAllowed\);/.test(olStore));
const allowed = olStore.slice(olStore.indexOf("export function openLibraryAllowed"), olStore.indexOf("const net ="));
check("İzin: anahtar, Kütüphane modülü, masaüstü uygulaması", ["s.openLibraryOn", "s.features.library", "isTauri()", "!s.platformMobile"].every((x) => allowed.includes(x)), allowed);
const commandFiles = walk("src")
  .filter((p) => /\.(ts|tsx)$/.test(p) && !p.includes("__test__"))
  .filter((p) => /["'`]open_library_/.test(code(src(p))));
check("Rust komutlarını yalnız net.ts çağırır", commandFiles.join(",") === "src/core/openLibrary/net.ts", commandFiles.join(", "));
const rawTauri = [...discoverFiles, "src/store/openLibraryStore.ts"].filter((p) => /@tauri-apps\/api\/(core|event)|\binvoke\(/.test(src(p)));
check("Ekranlar ve kayıt doğrudan Tauri komutu çağırmaz", rawTauri.length === 0, rawTauri.join(", "));
check("Ağ eylemleri izin yoksa çıkar", ["fetchCatalog", "startDownload", "resume", "retry"].every((a) => action(olStore, a).includes("openLibraryAllowed()")));
check("İndirme döngüsü her kitapta izni yeniden sorar", /if \(!openLibraryAllowed\(\)\) \{\s*apply\(\{ type: "pause" \}\);/.test(olStore));
check("Anahtar kapanınca süren indirme durur", /useAppStore\.subscribe\(\(s, prev\) => \{[\s\S]*?st\.pause\(\)/.test(olStore));

section("Kendiliğinden istek yok (K1)");
const prepare = action(olStore, "prepare");
check("prepare yalnız adres sabitine ve önbelleğe bakar", prepare.includes("net.configured()") && prepare.includes("readCache()") && !/loadCatalog|download|pump\(/.test(prepare), prepare);
check("Liste yalnız fetchCatalog içinde istenir", (olStore.match(/net\.loadCatalog\(/g) ?? []).length === 1 && action(olStore, "fetchCatalog").includes("net.loadCatalog("));
check("Kitap yalnız indirme döngüsünde iner", (olStore.match(/net\.download\(/g) ?? []).length === 1 && olStore.slice(olStore.indexOf("async function pump"), olStore.indexOf("const stopActive")).includes("net.download("));
const pumpCalls = (olStore.match(/void pump\(\)/g) ?? []).length;
const pumpInActions = ["startDownload", "resume", "retry"].reduce((n, a) => n + (action(olStore, a).match(/void pump\(\)/g) ?? []).length, 0);
check("İndirme döngüsü yalnız Başlat / Sürdür / Yeniden dene ile başlar", pumpCalls === 3 && pumpInActions === 3, `${pumpCalls}/${pumpInActions}`);
check("Saklanan kuyruk okunur ama başlatılmaz", /queue: loadQueue\(\),/.test(olStore) && !/loadQueue\(\)[^\n]*pump/.test(olStore));
const NET_ACTIONS = /\b(fetchCatalog|startDownload|downloadBook|resume|retry|askDownload)\(/;
const effects = Object.entries(discover).flatMap(([p, s]) => (s.match(/useEffect\(\(\) => \{[\s\S]*?\}, \[/g) ?? []).map((e) => [p, e] as const));
const badEffects = effects.filter(([, e]) => NET_ACTIONS.test(e));
check("Keşfet etkilerinde (useEffect) ağ eylemi yok", effects.length > 0 && badEffects.length === 0, badEffects.map(([p]) => p).join(", "));
const tab = discover[`${DISCOVER_DIR}/DiscoverTab.tsx`] ?? "";
check("Keşfet açılışta yalnız prepare çağırır", /useEffect\(\(\) => \{\s*void prepare\(\);\s*\}, \[prepare\]\);/.test(tab));
// Seçici satırları (`(s) => s.fetchCatalog`) çağrı değildir; her çağrı bir onClick satırında olmalı.
const CALL = /(?<![.\w])(fetchCatalog|startDownload|start|downloadBook|resume|retry|askDownload)\(/;
const offClick = Object.entries(discover).flatMap(([p, s]) =>
  s.split("\n").filter((l) => CALL.test(l) && !/onClick=/.test(l)).map((l) => `${p}: ${l.trim()}`),
);
const onClickCalls = Object.values(discover).reduce((n, s) => n + s.split("\n").filter((l) => CALL.test(l)).length, 0);
check("Düğme çağrıları bulundu", onClickCalls >= 8, String(onClickCalls));
check("Liste getirme ve indirme yalnız düğme tıklamasında", offClick.length === 0, offClick.join(" | "));
check("Metin içi arama yalnız cihazdaki kitaplarda (ağ yok)", !/net\./.test(action(olStore, "searchTexts")) && action(olStore, "searchTexts").includes("libraryReadFile"));

section("Uzak resim yok (K1, K7)");
const remote = [...Object.entries(discover), ["BookCard.tsx", code(card)] as const].filter(([, s]) => /https?:\/\//.test(s));
check("Discover ve kitap kartında adres yazılı değil", remote.length === 0, remote.map(([p]) => p).join(", "));
const catalogCover = Object.entries(discover).filter(([, s]) => /\b(book|b|it|item)\.cover\b/.test(s));
check("Katalogdaki kapak dosyası kullanılmaz", catalogCover.length === 0, catalogCover.map(([p]) => p).join(", "));
const imgs = Object.entries(discover).flatMap(([p, s]) => (s.match(/<img\b[^>]*>/g) ?? []).map((m) => `${p}: ${m}`));
check("Resim etiketleri yalnız üretilmiş kapak ya da cihazdaki kapak", imgs.length > 0 && imgs.every((m) => /src=\{(src|cover)\}/.test(m)), imgs.join(" | "));
const gen = discover[`${DISCOVER_DIR}/GeneratedCover.tsx`] ?? "";
check("Üretilmiş kapak veri adresinden", gen.includes("coverDataUrl(generateCover("));
check("Kitap kartı kapaksız açık kitaplık kitabına üretilmiş kapak koyar", /book\.origin \? \(\s*<GeneratedCover/.test(card));
check("Kitap kartında Kitap bilgisi maddesi", card.includes('t("library.info.menu")') && card.includes("<BookInfoDialog"));
const info = discover[`${DISCOVER_DIR}/BookInfoDialog.tsx`] ?? "";
check("Kitap bilgisi kaynak ve lisansı kayıttan okur", /o\.sourceName/.test(info) && /o\.license\.name/.test(info) && /o\.license\.evidenceUrl/.test(info) && !/useOpenLibrary/.test(info));
const page = discover[`${DISCOVER_DIR}/DiscoverBookPage.tsx`] ?? "";
check("Kitap sayfasında kaynak ve lisans", page.includes("sourceName(index, book)") && page.includes("book.license.name") && page.includes("book.license.evidenceUrl"));
check("Toplu onayda kitap sayısı ve toplam boyut", /plan\.count[\s\S]*formatBytes\(plan\.totalBytes/.test(discover[`${DISCOVER_DIR}/DownloadPlanDialog.tsx`] ?? ""));

section("Kayıt ve ekranlar");
check("Kayıt: openLibraryOn varsayılan açık", /\n\s+openLibraryOn: true,/.test(app));
check("Kayıt: openLibraryOn kalıcı (partialize)", /partialize:[\s\S]*\n\s+openLibraryOn: s\.openLibraryOn,/.test(app));
check("Kayıt: açılışta temizlenir (merge)", /openLibraryOn: typeof p\.openLibraryOn === "boolean" \? p\.openLibraryOn : current\.openLibraryOn/.test(app));
check("Önceki kalıcı alanlar yerinde", /partialize:[\s\S]*\n\s+features: s\.features,/.test(app) && /\n\s+modulesView: s\.modulesView,\n\s+modulesInstalled: s\.modulesInstalled,/.test(app));
const add = action(app, "libraryAddDownloaded");
const commitAt = add.indexOf("bookCommit(book)");
check("Rafa alma: dosya yoksa eklenmez (K4)", add.indexOf("exists(bookFileName(draft))") > 0 && add.indexOf("exists(bookFileName(draft))") < commitAt);
check("Rafa alma: aynı kitap ikinci kez eklenmez", add.indexOf('return "exists"') > 0 && add.indexOf('return "exists"') < commitAt);
check("Rafa alma: bozuk kaydın üstüne yazılmaz", add.indexOf('return "broken"') > 0 && add.indexOf('return "broken"') < commitAt);
check("Rafa alma: toplu indirmede not ertelenir", /if \(opts\?\.note !== false\)/.test(add) && /\{ note: q\.items\.length === 1 \}/.test(olStore));
check("Keşfet yalnız masaüstü uygulamasında ve ayar açıkken", /const discoverOn = app && !mobile && openLibraryOn;/.test(screen));
check("Keşfet sekmesi yalnız seçiliyken çizilir", /const discovering = discoverOn && tab === "discover";/.test(screen) && /\{discovering \? \(\s*<DiscoverTab \/>/.test(screen));
check("Rafım / Keşfet sekmeleri", screen.includes('t("library.tabs.shelf")') && screen.includes('t("library.tabs.discover")'));
check("Modül detayında Açık Kitaplık anahtarı", /role="switch"[\s\S]*aria-checked=\{openLibraryOn\}[\s\S]*setOpenLibraryOn\(!openLibraryOn\)/.test(detail));
check("Okuyucu yön kararını çekirdekten alır", /const rtl = isRtlEpub\(s\);/.test(epubView) && !/\(ar\|he\|fa/.test(epubView));

section("Metinler üç dilde eşit");
type Json = Record<string, unknown>;
const locales: Record<string, Json> = Object.fromEntries(["tr", "en", "ar"].map((l) => [l, JSON.parse(src(`src/i18n/locales/${l}/translation.json`)) as Json]));
function flatten(v: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (typeof v === "string") out[prefix] = v;
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}.${k}` : k, out);
  else out[prefix] = `<${typeof v}>`;
  return out;
}
const GROUPS = ["tabs", "openLibrary", "info", "discover"];
const PLURAL = /_(zero|one|two|few|many|other)$/;
const flat: Record<string, Record<string, string>> = {};
for (const l of ["tr", "en", "ar"]) {
  const lib = (locales[l].library ?? {}) as Json;
  flat[l] = {};
  for (const g of GROUPS) flatten(lib[g], `library.${g}`, flat[l]);
}
const bases = (l: string) => [...new Set(Object.keys(flat[l]).map((k) => k.replace(PLURAL, "")))].sort();
const trBases = bases("tr");
check("tr: anahtarlar var", trBases.length > 60, String(trBases.length));
for (const l of ["en", "ar"]) {
  const b = bases(l);
  const diff = b.filter((k) => !trBases.includes(k)).concat(trBases.filter((k) => !b.includes(k)));
  check(`${l}: anahtar seti tr ile aynı`, diff.length === 0, diff.join(", "));
}
for (const l of ["tr", "en", "ar"]) {
  const empty = Object.entries(flat[l]).filter(([, v]) => typeof v !== "string" || !v.trim()).map(([k]) => k);
  check(`${l}: boş metin yok`, empty.length === 0, empty.join(", "));
}
const pluralBases = [...new Set(Object.keys(flat.tr).filter((k) => PLURAL.test(k)).map((k) => k.replace(PLURAL, "")))];
check("Çoğul anahtarlar", pluralBases.length >= 5 && pluralBases.every((b) =>
  ["tr", "en"].every((l) => flat[l][`${b}_one`] && flat[l][`${b}_other`]) &&
  ["zero", "one", "two", "few", "many", "other"].every((f) => flat.ar[`${b}_${f}`])), pluralBases.join(", "));
const holders = (s: string) => [...new Set(s.match(/\{\{\w+\}\}/g) ?? [])].sort().join(",");
const holderDiff = trBases.filter((b) => {
  const pick = (l: string) => flat[l][b] ?? flat[l][`${b}_other`] ?? "";
  return holders(pick("tr")) !== holders(pick("en")) || holders(pick("tr")) !== holders(pick("ar"));
});
check("Yer tutucular üç dilde aynı", holderDiff.length === 0, holderDiff.join(", "));
const ARABIC = /[؀-ۿ]/;
const latinAr = Object.entries(flat.ar).filter(([, v]) => !ARABIC.test(v)).map(([k]) => k);
check("ar: metinler Arapça harfle", latinAr.length === 0, latinAr.join(", "));

const usedFiles = [...Object.values(discover), olStore, code(screen), code(card), code(detail)];
const used = [...new Set(usedFiles.flatMap((s) => [...s.matchAll(/\bt\("(library\.(?:tabs|openLibrary|info|discover)\.[\w.]+)"/g)].map((m) => m[1])))];
const missing = used.filter((k) => !(k in flat.tr) && !(`${k}_one` in flat.tr));
check("Kullanılan her anahtar çeviride var", used.length > 40 && missing.length === 0, missing.join(", "));
const results = (app.match(/libraryAddDownloaded: \(draft: Book, opts\?: \{ note\?: boolean \}\) => Promise<([^>]+)>/)?.[1] ?? "")
  .split("|")
  .map((x) => x.trim().replace(/"/g, ""))
  .filter((x) => x && x !== "added" && x !== "exists");
check("Rafa alınamama nedenlerinin metni var", results.length === 3 && results.every((r) => ["tr", "en", "ar"].every((l) => flat[l][`library.discover.addFailed.${r}`])), results.join(","));

section("Dönem adı");
const fakeT = ((k: string, o?: { n?: number }) => (o?.n !== undefined ? `${k}:${o.n}` : k)) as unknown as Parameters<typeof periodLabel>[1];
check("870 vefatlı yazar 9. yüzyıl", periodLabel("c9", fakeT) === "library.discover.period.century:9");
check("MÖ dönem", periodLabel("c-4", fakeT) === "library.discover.period.centuryBc:4");
check("Bilinmeyen dönem", periodLabel("unknown", fakeT) === "library.discover.period.unknown" && periodLabel("x", fakeT) === "library.discover.period.unknown");

console.log(`\n${ran - fails}/${ran} geçti`);
process.exit(fails === 0 ? 0 : 1);
