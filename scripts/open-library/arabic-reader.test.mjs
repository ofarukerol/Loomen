// Açık kitaplık (LOM-103): hazırlık aracının ürettiği Arapça EPUB, Loomen okuyucusunun KENDİ koduyla
// açılır (src/core/library ve src/core/openLibrary, esbuild ile derlenir). Ağ yok; tüm veri kurgusal.
// Denetlenen: sağdan sola kararı, harekelerin korunması, harekesiz arama, Arapça çizim + notun kayıt
// ve kasa notunda bozulmadan durması.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildArabicEpub, parseArabicText } from './arabic-epub.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const cacheDir = path.join(root, 'node_modules', '.cache', 'loomen-arabic-reader');

async function loadReader() {
  const esbuild = await import('esbuild');
  await fs.mkdir(cacheDir, { recursive: true });
  const outfile = path.join(cacheDir, 'reader.mjs');
  await esbuild.build({
    stdin: {
      contents: [
        'export { readZip } from "./src/core/library/zip.ts";',
        'export { parseEpub, isRtlEpub, chapterTitle } from "./src/core/library/epub.ts";',
        'export { relocateRange } from "./src/core/library/epubAnchor.ts";',
        'export { newBook, addHighlight, sha256Hex } from "./src/core/library/model.ts";',
        'export { encodeBook, decodeBook } from "./src/core/library/codec.ts";',
        'export { bookNoteTemplate, insertHighlightBlock } from "./src/core/library/noteSync.ts";',
        'export { epubChapterTexts, searchBookTexts } from "./src/core/openLibrary/textSearch.ts";',
        'export { generateCover } from "./src/core/openLibrary/cover.ts";',
      ].join('\n'),
      resolveDir: root, sourcefile: 'arabic-reader-entry.ts', loader: 'ts',
    },
    bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent',
  });
  return import(`${pathToFileURL(outfile).href}?t=${Date.now()}`);
}

const SOURCE = [
  '######OpenITI#',
  '#META# 010.BookTITLE :: صحيح البخاري',
  '#META# 020.AuthorNAME :: محمد بن إسماعيل البخاري',
  '#META#Header#End#',
  '### | كِتَابُ بَدْءِ الْوَحْيِ',
  '# حَدَّثَنَا الْحُمَيْدِيُّ قَالَ: إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى.',
  'PageV01P002',
  '# فَمَنْ كَانَتْ هِجْرَتُهُ إِلَى دُنْيَا يُصِيبُهَا',
  '~~ فَهِجْرَتُهُ إِلَى مَا هَاجَرَ إِلَيْهِ.',
  '### | كِتَابُ الإِيمَانِ',
  '# بُنِيَ الإِسْلاَمُ عَلَى خَمْسٍ.',
].join('\n');

const reader = await loadReader();
const parsed = parseArabicText(SOURCE);
const bytes = buildArabicEpub({
  ...parsed, id: 'a'.repeat(64), modified: '2026-11-20T00:00:00Z',
  coverSvg: reader.generateCover({ title: parsed.title, author: parsed.author, category: 'Hadis' }),
});

test('Arapça EPUB okuyucuda sağdan sola açılır', () => {
  const s = reader.parseEpub(reader.readZip(bytes));
  assert.equal(s.direction, 'rtl');
  assert.equal(s.language, 'ar');
  assert.equal(reader.isRtlEpub(s), true);
  assert.equal(s.title, 'صحيح البخاري');
  assert.equal(s.spine.length, 2);
  assert.equal(reader.chapterTitle(s, 1), 'كِتَابُ الإِيمَانِ');
});

test('bölüm metninde harekeler korunur, sayfa işaretleri girmez', () => {
  const chapters = reader.epubChapterTexts(bytes);
  assert.equal(chapters.length, 2);
  assert.ok(chapters[0].text.includes('إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ'));
  assert.ok(!/PageV/.test(chapters[0].text));
  assert.ok(chapters[0].text.includes('يُصِيبُهَا فَهِجْرَتُهُ'), 'devam satırı (~~) paragrafa bağlanır');
});

test('harekesiz arama harekeli metni bulur, alıntı asıl yazımla gelir', () => {
  const chapters = reader.epubChapterTexts(bytes);
  const books = [{ bookId: 'b', title: parsed.title, chapters }];
  const hits = reader.searchBookTexts(books, 'انما الاعمال بالنيات');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].spine, 0);
  assert.equal(hits[0].match, 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ');
  assert.deepEqual(
    reader.searchBookTexts(books, 'بُنِيَ الإِسْلاَمُ').map((h) => [h.spine, h.start]),
    reader.searchBookTexts(books, 'بني الاسلام').map((h) => [h.spine, h.start]),
  );
});

test('Arapça çizim ve not kayıtta ve kasa notunda bozulmadan durur', async () => {
  const s = reader.parseEpub(reader.readZip(bytes));
  const chapters = reader.epubChapterTexts(bytes);
  const text = chapters[0].text;
  const quote = 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ';
  const start = text.indexOf(quote);
  const end = start + quote.length;
  const hash = await reader.sha256Hex(bytes);
  let book = reader.newBook({ hash, size: bytes.length, fileName: 'sahih.epub', format: 'epub', notePath: 'Kütüphane/صحيح البخاري.md', title: parsed.title }, 1);
  const note = 'نية — niyet hadisi';
  const { book: withHl, highlight } = reader.addHighlight(book, {
    text: quote, color: 'yellow', note, chapter: reader.chapterTitle(s, 0),
    anchor: { kind: 'epub', spine: 0, href: s.spine[0].path, start, end },
  }, 2, 'h1');
  book = withHl;
  const back = reader.decodeBook(reader.encodeBook(book));
  assert.ok(back);
  assert.equal(back.highlights[0].text, quote);
  assert.equal(back.highlights[0].note, note);
  assert.deepEqual(reader.relocateRange(text, start, end, back.highlights[0].text), [start, end]);
  const md = reader.bookNoteTemplate(book);
  assert.ok(md.includes(`> ${quote}`), 'alıntı notta harekeleriyle');
  assert.ok(md.includes(note), 'not kasadaki notta');
  const empty = reader.bookNoteTemplate({ ...book, highlights: [] });
  const inserted = reader.insertHighlightBlock(empty, book, highlight, ['h1']);
  assert.ok(inserted.includes(`> ${quote}`) && inserted.includes(note));
});
