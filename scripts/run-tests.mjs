#!/usr/bin/env node
// Çekirdek node testlerini derleyip koşturur — `npm test`.
//
// Yeni bağımlılık yok: esbuild zaten Vite ile geliyor. Testler saf çekirdek modüllerini
// çağırır (React/i18n kurulumu istemez), bu yüzden tek dosya halinde bundle edilip
// node ile çalıştırılırlar.
//
// Derleme esbuild'in JS API'siyle yapılır, `node_modules/.bin/esbuild` ile DEĞİL: oradaki
// dosya platforma göre ya Go ikilisi ya kabuk betiğidir ve Windows'ta spawn edilemiyordu
// (testler o yüzden yalnız macOS'ta koşuyordu).
//
// vaultTest gerçek bir kasa klasörü ister; argüman verilmezse depodaki demo-vault kullanılır.
import { spawnSync } from "node:child_process";
import { build as bundle } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "node_modules", ".cache", "loomen-test");
mkdirSync(outDir, { recursive: true });

const vault = process.argv[2] ?? join(root, "demo-vault");

/** Testler: [dosya, ek argümanlar]. Kaynağı yoksa atlanır (dalda olmayan modüller). */
const suites = [
  ["scripts/open-library/prepare.test.mjs", []],
  ["scripts/open-library/intake.test.mjs", []],
  ["scripts/open-library/curate.test.mjs", []],
  ["scripts/open-library/catalog.test.mjs", []],
  ["scripts/open-library/package.test.mjs", []],
  // LOM-103 Açık Kitaplık (kaynağı gelince koşar).
  ["scripts/open-library/app-catalog.test.mjs", []],
  ["scripts/open-library/arabic-reader.test.mjs", []],
  ["src/core/__test__/coreTest.ts", []],
  ["src/core/__test__/recurrenceTest.ts", []],
  ["src/core/__test__/planDayTest.ts", []],
  ["src/core/__test__/onThisDayTest.ts", []],
  ["src/core/__test__/dayNavTest.ts", []],
  ["src/core/__test__/vaultTest.ts", existsSync(vault) ? [vault] : null],
  ["src/core/__test__/srsTest.ts", []],
  ["src/core/__test__/srsListTest.ts", []],
  ["src/core/__test__/srsListViewTest.ts", []],
  ["src/core/__test__/srsSettingsTest.ts", []],
  ["src/core/__test__/srsRebuildTest.ts", []],
  ["src/core/__test__/srsStoreSafetyTest.ts", []],
  ["src/core/__test__/reviewI18nTest.ts", []],
  ["src/core/__test__/habitTest.ts", []],
  ["src/core/__test__/habitViewTest.ts", []],
  ["src/core/__test__/readingTest.ts", []],
  ["src/core/__test__/aiTest.ts", []],
  ["src/core/__test__/editorTest.ts", []],
  ["src/core/__test__/ctxMenuTest.ts", []],
  ["src/core/__test__/selectionBarTest.ts", []],
  ["src/core/__test__/mobileTest.ts", []],
  ["src/core/__test__/settingsMobileTest.ts", []],
  ["src/core/__test__/writeErrorTest.ts", []],
  ["src/core/__test__/atomicWriteTest.ts", []],
  ["src/core/__test__/pomoSyncTest.ts", []],
  ["src/core/__test__/secretsTest.ts", []],
  ["src/core/__test__/inFlightTest.ts", []],
  ["src/core/__test__/writeErrorBarTest.ts", []],
  ["src/core/__test__/autoSyncTest.ts", []],
  ["src/core/__test__/vaultBaseTest.ts", []],
  ["src/core/__test__/syncStaleBarTest.ts", []],
  ["src/core/__test__/openErrorTest.ts", []],
  ["src/core/__test__/vaultOpenErrorBarTest.ts", []],
  ["src/core/__test__/updaterTest.ts", []],
  ["src/core/__test__/mobileUpdateTest.ts", []],
  ["src/core/__test__/windowDragTest.ts", []],
  ["src/core/__test__/gcalItemsTest.ts", []],
  ["src/core/__test__/gcalSyncStateTest.ts", []],
  ["src/core/__test__/gcalWindowTest.ts", []],
  ["src/core/__test__/graphTest.ts", []],
  ["src/core/__test__/pinchTest.ts", []],
  ["src/core/__test__/helpTest.ts", []],
  ["src/core/__test__/rightPanelTest.ts", []],
  ["src/core/__test__/leftPanelTest.ts", []],
  ["src/core/__test__/agendaViewTest.ts", []],
  ["src/core/__test__/sideCardsTest.ts", []],
  ["src/core/__test__/featuresTest.ts", []],
  ["src/core/__test__/modulesTest.ts", []],
  ["src/core/__test__/tableWrapTest.ts", []],
  ["src/core/__test__/tableMoveTest.ts", []],
  ["src/core/__test__/autoTitleTest.ts", []],
  ["src/core/__test__/tableFormulaTest.ts", []],
  ["src/core/__test__/formulaSuggestTest.ts", []],
  ["src/core/__test__/tableCurrencyTest.ts", []],
  ["src/core/__test__/tableFormatTest.ts", []],
  ["src/core/__test__/libraryTest.ts", []],
  ["src/core/__test__/libraryNoteTest.ts", []],
  ["src/core/__test__/libraryLinkTest.ts", []],
  ["src/core/__test__/kindleTest.ts", []],
  ["src/core/__test__/luaTest.ts", []],
  ["src/core/__test__/koreaderTest.ts", []],
  ["src/core/__test__/sqliteTest.ts", []],
  ["src/core/__test__/koboTest.ts", []],
  ["src/core/__test__/shareTest.ts", []],
  ["src/core/__test__/libraryReviewTest.ts", []],
  ["src/core/__test__/inkTest.ts", []],
  ["src/core/__test__/photoQuoteTest.ts", []],
  ["src/core/__test__/aiLibraryTest.ts", []],
  ["src/core/__test__/readingStatsTest.ts", []],
  // LOM-83 görüntüleyici parçaları (kaynağı gelince koşar).
  ["src/core/__test__/pdfAnchorTest.ts", []],
  ["src/core/__test__/zipTest.ts", []],
  ["src/core/__test__/epubTest.ts", []],
  ["src/core/__test__/editorWidthTest.ts", []],
  // LOM-103 Açık Kitaplık çekirdeği ve ekran kaynak metni denetimi.
  ["src/core/__test__/openLibraryCatalogTest.ts", []],
  ["src/core/__test__/openLibrarySearchTest.ts", []],
  ["src/core/__test__/openLibraryCoverTest.ts", []],
  ["src/core/__test__/openLibraryQueueTest.ts", []],
  ["src/core/__test__/openLibraryBookTest.ts", []],
  ["src/core/__test__/openLibraryTextSearchTest.ts", []],
  ["src/core/__test__/openLibraryUiTest.ts", []],
];

let failed = 0;
let ran = 0;

for (const [src, args] of suites) {
  if (!existsSync(join(root, src))) continue; // bu dalda yok
  const name = src.split("/").pop().replace(/\.ts$/, "");
  if (args === null) {
    console.log(`\n⏭  ${name} atlandı (kasa klasörü yok: ${vault})`);
    continue;
  }
  if (src.endsWith('.test.mjs')) {
    console.log(`\n── ${name} ──`);
    const run = spawnSync(process.execPath, ['--test', join(root, src), ...args], { cwd: root, stdio: 'inherit' });
    ran++;
    if (run.status !== 0) failed++;
    continue;
  }
  const out = join(outDir, `${name}.mjs`);
  try {
    await bundle({
      entryPoints: [join(root, src)],
      bundle: true,
      platform: "node",
      format: "esm",
      // google.ts Vite ortam değişkeni okur; node'da `import.meta.env` yoktur.
      define: { "import.meta.env": "{}" },
      // CJS paketler (react-dom/server) node yerleşiklerini `require` ile ister; ESM çıktıda
      // `require` yok, burada sağlanır.
      banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
      outfile: out,
      logLevel: "error",
    });
  } catch {
    console.error(`\n✗ ${name} derlenemedi`);
    failed++;
    continue;
  }
  console.log(`\n── ${name} ──`);
  const run = spawnSync(process.execPath, [out, ...args], { cwd: root, stdio: "inherit" });
  ran++;
  if (run.status !== 0) failed++;
}

if (ran === 0) {
  console.error("Hiçbir test koşmadı.");
  process.exit(1);
}
console.log(failed === 0 ? `\n✅ ${ran} test dosyasının tümü geçti` : `\n❌ ${failed}/${ran} test dosyası başarısız`);
process.exit(failed === 0 ? 0 : 1);
