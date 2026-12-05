import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { intake } from './intake.mjs';
import { curate } from './curate.mjs';
import { catalog } from './catalog.mjs';
import { pack } from './package.mjs';
import { writeZip } from './zip.mjs';
import { buildAppCatalog, catalogObjectPath, parseApprovals, parsePeriods, validateAppCatalog, writeAppCatalog } from './app-catalog.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const rules = JSON.parse(await fs.readFile(path.join(here, 'sources.example.json'), 'utf8'));
const layout = JSON.parse(await fs.readFile(path.join(here, 'layout.example.json'), 'utf8'));
const tree = JSON.parse(await fs.readFile(path.join(here, 'categories.tr.json'), 'utf8')).tree;
const EV = 'https://example.org/lisans';
const readJson = async (p) => JSON.parse(await fs.readFile(p, 'utf8'));
const has = (p) => fs.lstat(p).then(() => true, () => false);
const lines = (...rows) => rows.map(r => JSON.stringify(r)).join('\n') + '\n';
const allow = (key, region = 'TR') => ({ key, region, decision: 'allow', by: 'Kurgusal Onaylayan' });

// Tüm veriler kurgusaldır; ağa çıkılmaz.
function makeEpub(n, creator) {
  const opf = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">x${n}</dc:identifier><dc:title>Kurgusal Kitap ${n}</dc:title><dc:creator>${creator}</dc:creator><dc:language>tr-TR</dc:language></metadata><manifest><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>`;
  return writeZip([
    { name: 'mimetype', data: 'application/epub+zip' },
    { name: 'META-INF/container.xml', data: '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>' },
    { name: 'OEBPS/content.opf', data: opf },
    { name: 'OEBPS/c1.xhtml', data: `<html><body><p>Kurgusal metin numara ${n}.</p></body></html>` },
  ]);
}
const ARABIC = Buffer.from('# َبَابٌ\n# هَذَا كِتَابٌ تَجْرِيبِيٌّ فِي الْحَدِيثِ\n# وَهَذِهِ فِقْرَةٌ أُخْرَى مِنَ الْكِتَابِ\n');

// Kurgusal koleksiyon: 4 açık EPUB, 1 kapalı, 1 Arapça (EPUB'a çevrilir), 1 düz metin (okuyucu açmaz).
const fx = {};
before(async () => {
  const root = fx.root = await fs.mkdtemp(path.join(os.tmpdir(), 'loomen-app-catalog-'));
  const lists = path.join(root, 'lists'), work = fx.intake = path.join(root, 'work');
  const curated = path.join(root, 'curated'), cat = path.join(root, 'catalog');
  await fs.mkdir(lists);
  const items = [];
  const add = (source, id, ext, bytes, license = 'Public Domain') => items.push({ source, id, ext, bytes, license });
  for (let i = 0; i < 4; i++) add('gutenberg', `g${i}`, 'epub', makeEpub(i, i < 2 ? 'Yazar Bir' : 'Yazar İki'));
  add('gutenberg', 'p0', 'epub', makeEpub(10, 'Kapalı Yazar'), 'CC BY-NC');
  add('openiti', 'o0', 'txt', ARABIC);
  add('wikisource', 'w0', 'txt', Buffer.from('Plain English text that stays a text file.\n'));
  const served = new Map(items.map(i => [`https://${i.source}.example.org/${i.id}`, i.bytes]));
  const bySource = new Map();
  for (const i of items) bySource.set(i.source, [...(bySource.get(i.source) ?? []), { id: i.id, url: `https://${i.source}.example.org/${i.id}`, ext: i.ext, title: `Kurgusal ${i.id}`, license: i.license, evidenceUrl: `${EV}/${i.id}`, verified: true }]);
  for (const [source, list] of bySource) await fs.writeFile(path.join(lists, `${source}.jsonl`), list.map(x => JSON.stringify(x)).join('\n') + '\n');
  await intake({ rules, lists, work, sleep: async () => {}, fetcher: async (url) => [served.get(url)] });
  await curate({ rules, work, output: curated });
  const overrides = { 'gutenberg:g0': 'islami-hadis-metinleri', 'openiti:o0': 'islami-hadis-metinleri', 'gutenberg:g2': 'diger' };
  await catalog({ config: { version: 1, overrides }, tree, curated, output: cat });
  const r = await pack({ layout, rules, intake: work, curated, catalog: cat, output: path.join(root, 'out'), id: 'cekim-1', mode: 'sample' });
  fx.pkg = r.package;
  fx.authors = await readJson(path.join(r.package, 'authors.json'));
});
after(() => fx.root && fs.rm(fx.root, { recursive: true, force: true }));

const build = (approvals, extra = {}) => buildAppCatalog({ packageDir: fx.pkg, intake: fx.intake, approvals, ...extra });

test('(1) Yalnız Türkiye onayı olan kitap listeye girer; onaysız ve reddedilen dışarıda kalır', async () => {
  const { catalog: c, excluded } = await build(lines(
    allow('gutenberg:g0'), allow('gutenberg:g2'), allow('openiti:o0'),
    { key: 'gutenberg:g1', region: 'TR', decision: 'deny', by: 'Kurgusal Onaylayan' },
  ));
  assert.equal(c.region, 'TR');
  assert.deepEqual(c.books.map(b => b.key), ['gutenberg:g0', 'gutenberg:g2', 'openiti:o0']);
  assert.deepEqual(excluded, [
    { key: 'gutenberg:g1', reason: 'denied' },
    { key: 'gutenberg:g3', reason: 'no-approval' },
    { key: 'wikisource:w0', reason: 'format' },
  ]);
});

test('(2) Türkiye onayı başka ülkeye, başka ülkenin onayı Türkiye\'ye sayılmaz', async () => {
  const approvals = lines(allow('gutenberg:g0', 'TR'), allow('gutenberg:g1', 'DE'));
  const tr = await build(approvals);
  assert.deepEqual(tr.catalog.books.map(b => b.key), ['gutenberg:g0']);
  const de = await build(approvals, { region: 'DE' });
  assert.equal(de.catalog.region, 'DE');
  assert.deepEqual(de.catalog.books.map(b => b.key), ['gutenberg:g1']);
  // Onay dosyası boşsa liste boştur.
  assert.equal((await build('')).catalog.books.length, 0);
  // Toplu ("tümü") onay yazılamaz.
  for (const region of ['*', 'ALL', 'tr', 'WORLD', '']) assert.throws(() => parseApprovals(lines({ ...allow('gutenberg:g0'), region })), /iki büyük harfli/);
  await assert.rejects(build('', { region: 'tr' }), /iki büyük harfli/);
});

test('(3) Kapalı arşiv kitabı onaylansa bile girmez; depo adı ve kapalı yol yazılmaz', async () => {
  const { catalog: c, ignored } = await build(lines(allow('gutenberg:p0'), allow('gutenberg:g0'), allow('gutenberg:yok')));
  assert.deepEqual(c.books.map(b => b.key), ['gutenberg:g0']);
  assert.deepEqual(ignored, [{ line: 1, key: 'gutenberg:p0', reason: 'private' }, { line: 3, key: 'gutenberg:yok', reason: 'unknown' }]);
  const text = JSON.stringify(c);
  assert.ok(!text.includes(layout.targets.public.bucket));
  assert.ok(!text.includes(layout.targets.private.bucket));
  assert.ok(!text.includes('bucket'));
  assert.ok(!text.includes('/private/') && !text.includes('archive/'));
  assert.ok(!text.includes('Kapalı Yazar'));
  assert.equal(c.books[0].file.path, 'books/snapshots/cekim-1/gutenberg/public/g0.epub');
});

test('(4) Düz metin onaylansa bile girmez (okuyucu açmıyor)', async () => {
  const { catalog: c, excluded } = await build(lines(allow('wikisource:w0')));
  assert.equal(c.books.length, 0);
  assert.deepEqual(excluded.find(x => x.key === 'wikisource:w0'), { key: 'wikisource:w0', reason: 'format' });
});

test('(5) Kitapta kaynak, lisans, kanıt, dil ve biçim; yazar ve kategori yalnız listedeki kitaplardan', async () => {
  const yazarBir = fx.authors.authors.find(a => a.name === 'Yazar Bir').id;
  const periods = lines({ authorId: yazarBir, deathYear: 870 }, { authorId: 'listede-olmayan', deathYear: 1000 });
  const { catalog: c } = await build(lines(allow('gutenberg:g0'), allow('openiti:o0')), { periods });
  const g0 = c.books.find(b => b.key === 'gutenberg:g0'), o0 = c.books.find(b => b.key === 'openiti:o0');
  assert.deepEqual(g0.license, { id: 'public-domain', name: 'Kamu malı', evidenceUrl: `${EV}/g0` });
  assert.equal(g0.source, 'gutenberg');
  assert.equal(g0.format, 'epub');
  assert.equal(g0.language, 'tr');
  assert.equal(g0.cover, null); // SVG kapak listeye girmez; uygulama kendi kapağını üretir.
  assert.equal(o0.language, 'ar');
  assert.equal(o0.format, 'epub');
  assert.deepEqual(c.sources, [{ id: 'openiti', name: 'OpenITI' }, { id: 'gutenberg', name: 'Project Gutenberg' }]);
  assert.deepEqual(c.categories, [{ id: 'islami', name: 'İslami Eserler', children: [{ id: 'islami-hadis-metinleri', name: 'Hadis Metinleri' }] }]);
  assert.deepEqual(c.authors.map(a => a.id), [yazarBir]);
  assert.equal(c.authors[0].deathYear, 870);
  assert.equal(g0.authorId, yazarBir);
  assert.equal(o0.authorId, null);
  for (const b of c.books) {
    const real = await fs.readFile(path.join(fx.root, 'curated', 'input', ...b.file.path.split('/').slice(-3)));
    assert.equal(real.length, b.file.size);
  }
});

test('(6) Aynı girdi aynı baytı verir; onay satırlarının sırası sonucu değiştirmez', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'loomen-app-out-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const a = path.join(dir, 'a.jsonl'), b = path.join(dir, 'b.jsonl');
  await fs.writeFile(a, lines(allow('gutenberg:g0'), allow('gutenberg:g3'), allow('openiti:o0')));
  await fs.writeFile(b, lines(allow('openiti:o0'), allow('gutenberg:g0'), allow('gutenberg:g3')));
  const out = path.join(dir, 'liste', 'catalog.TR.json');
  const r1 = await writeAppCatalog({ packageDir: fx.pkg, intake: fx.intake, approvalsFile: a, output: out });
  const first = await fs.readFile(out);
  await writeAppCatalog({ packageDir: fx.pkg, intake: fx.intake, approvalsFile: b, output: out });
  assert.ok(first.equals(await fs.readFile(out)));
  assert.equal(first.toString('utf8'), r1.bytes);
  assert.deepEqual((await fs.readdir(path.dirname(out))), ['catalog.TR.json']); // geçici dosya kalmaz
  validateAppCatalog(JSON.parse(first.toString('utf8')));
});

test('(7) Tutarsız girdide durur ve hiçbir şey yazmaz', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'loomen-app-bad-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const work = path.join(dir, 'work');
  await fs.cp(fx.intake, work, { recursive: true });
  const recFile = path.join(work, 'records', 'gutenberg', 'g0.json');
  const rec = await readJson(recFile);
  await fs.rm(recFile);
  await fs.writeFile(recFile, JSON.stringify({ ...rec, decision: 'private' }));
  const approvals = path.join(dir, 'onay.jsonl'), out = path.join(dir, 'catalog.json');
  await fs.writeFile(approvals, lines(allow('gutenberg:g0')));
  await assert.rejects(writeAppCatalog({ packageDir: fx.pkg, intake: work, approvalsFile: approvals, output: out }), /alım kaydında private/);
  assert.equal(await has(out), false);
  // Kanıtsız kayıt da kabul edilmez.
  await fs.rm(recFile);
  await fs.writeFile(recFile, JSON.stringify({ ...rec, evidenceUrl: 'http://example.org' }));
  await assert.rejects(writeAppCatalog({ packageDir: fx.pkg, intake: work, approvalsFile: approvals, output: out }), /lisans kanıtı/);
  // Kayıt hiç yoksa da durur.
  await fs.rm(recFile);
  await assert.rejects(writeAppCatalog({ packageDir: fx.pkg, intake: work, approvalsFile: approvals, output: out }), /alım kaydı yok/);
  assert.equal(await has(out), false);
  // Çıktı paket ya da alım klasörünün içine yazılmaz.
  await assert.rejects(writeAppCatalog({ packageDir: fx.pkg, intake: fx.intake, approvalsFile: approvals, output: path.join(fx.pkg, 'catalog.json') }), /içinde olamaz/);
});

test('(8) Onay ve dönem dosyası denetimi', () => {
  assert.throws(() => parseApprovals(lines(allow('gutenberg:g0'), allow('gutenberg:g0'))), /iki kez/);
  assert.throws(() => parseApprovals(lines({ ...allow('gutenberg:g0'), by: ' ' })), /onaylayanın/);
  assert.throws(() => parseApprovals(lines({ ...allow('gutenberg:g0'), decision: 'yes' })), /allow/);
  assert.throws(() => parseApprovals(lines({ ...allow('gutenberg:g0'), sha: 'x' })), /bilinmeyen alan/);
  assert.throws(() => parseApprovals(lines({ ...allow('gutenberg:g0'), at: '20.11.2026' })), /tarih/);
  assert.throws(() => parseApprovals(lines(allow('../g0'))), /anahtar/);
  assert.throws(() => parseApprovals('{bozuk\n'), /satır 1/);
  assert.equal(parseApprovals(lines(allow('gutenberg:g0'), allow('gutenberg:g0', 'DE'))).length, 2);
  assert.throws(() => parsePeriods(lines({ authorId: 'a', deathYear: 'h. 256' })), /tam sayı/);
  assert.throws(() => parsePeriods(lines({ authorId: 'a', deathYear: 1 }, { authorId: 'a', deathYear: 2 })), /iki kez/);
});

test('(9) Örnek dosyalar sözleşmeye uyar; depo adı ya da fazladan alan reddedilir', async () => {
  const example = await readJson(path.join(here, 'app-catalog.example.json'));
  validateAppCatalog(example);
  const regions = parseApprovals(await fs.readFile(path.join(here, 'regions.example.jsonl'), 'utf8'));
  assert.ok(regions.length >= 3);
  const bad = (mutate) => { const c = structuredClone(example); mutate(c); assert.throws(() => validateAppCatalog(c)); };
  bad(c => { c.books[0].file.bucket = 'depo'; });
  bad(c => { c.bucket = 'depo'; });
  bad(c => { c.books[0].file.path = '../gizli/kitap.epub'; });
  bad(c => { c.books[0].file.path = 'https://depo.example.org/kitap.epub'; });
  bad(c => { c.books[0].format = 'txt'; });
  bad(c => { c.books[0].license.evidenceUrl = 'http://example.org'; });
  bad(c => { c.books[0].cover.path = 'books/snapshots/x/gutenberg/public/k.cover.svg'; });
  bad(c => { c.books[0].category = 'olmayan'; });
  bad(c => { c.version = 2; });
  bad(c => { c.region = 'tr'; });
  assert.equal(catalogObjectPath('TR'), 'app/v1/catalog.TR.json');
});

test('(10) Komut satırı listeyi yazar ve yükleme yapmadığını söyler', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'loomen-app-cli-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const approvals = path.join(dir, 'onay.jsonl'), out = path.join(dir, 'catalog.TR.json');
  await fs.writeFile(approvals, lines(allow('gutenberg:g0'), allow('gutenberg:p0')));
  const run = spawnSync(process.execPath, [path.join(here, 'app-catalog.mjs'), 'build', fx.pkg, fx.intake, approvals, out], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Listeye giren kitap: 1/);
  assert.match(run.stdout, /kapalı arşiv kitabı/);
  assert.match(run.stdout, /app\/v1\/catalog\.TR\.json/);
  assert.match(run.stdout, /Hiçbir yere yükleme yapılmadı/);
  assert.equal((await readJson(out)).books.length, 1);
  const wrong = spawnSync(process.execPath, [path.join(here, 'app-catalog.mjs'), 'build', fx.pkg], { encoding: 'utf8' });
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /Kullanım/);
});
