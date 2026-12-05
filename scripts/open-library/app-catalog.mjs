// Açık kitaplık: uygulamanın okuyacağı kitap listesi (sözleşme sürüm 1). Yalnız Node yerleşikleri.
// Ağ, yükleme ve silme yok; girdi klasörlerine hiçbir şey yazılmaz.
//
//   app-catalog.mjs build <paket> <alım> <ülke-onayları.jsonl> <çıktı.json> [--region TR] [--periods <dosya.jsonl>]
//
// Girdi: package.mjs'in `package/` klasörü (books.public.json, books.private.json, authors.json,
// categories.tr.json), intake.mjs çalışma klasörü (records/<kaynak>/<id>.json) ve ülke onay dosyası.
// Listeye yalnız şu kitap girer: açık listede, alım kaydında açık ve kanıtlı, okuyucunun açtığı biçimde
// (epub/pdf) ve onay dosyasında tam o ülke için "allow" satırı olan. Başka ülkenin onayı sayılmaz.
// Çıktıda depo adı yoktur; dosyalar açık bölümün kök adresine göre nesne yoluyla verilir.
// Zaman damgası yazılmaz: aynı girdi aynı baytı verir.
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalizeLicense, segment } from './rights.mjs';

const fail = (message) => { throw new Error(message); };
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const byStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isHttps = (url) => { try { return typeof url === 'string' && new URL(url).protocol === 'https:'; } catch { return false; } };

export const APP_CATALOG_VERSION = 1;
export const DEFAULT_REGION = 'TR';
/** Okuyucunun açtığı biçimler (src/core/library: pdf ve epub). */
export const READER_FORMATS = ['epub', 'pdf'];
/** Listenin açık bölümdeki önerilen nesne yolu; uygulama kök adrese bunu ekler. */
export const catalogObjectPath = (region) => `app/v1/catalog.${region}.json`;
// Kaynak sırası kurallardaki gibi; görünen adlar uygulamada gösterilir.
const SOURCE_NAMES = [
  ['openiti', 'OpenITI'], ['standard-ebooks', 'Standard Ebooks'], ['gutenberg', 'Project Gutenberg'],
  ['wikisource', 'Vikikaynak'], ['hindawi', 'Hindawi'], ['shamela', 'Şamile'],
];
const LICENSE_NAMES = { 'public-domain': 'Kamu malı', cc0: 'CC0', 'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA' };
const COVER_FORMATS = ['png', 'jpg', 'jpeg'];
const REGION_RE = /^[A-Z]{2}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const APPROVAL_KEYS = new Set(['key', 'region', 'decision', 'by', 'at', 'note']);
const PERIOD_KEYS = new Set(['authorId', 'deathYear']);

async function lstat(p) { try { return await fs.lstat(p); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
async function readRegular(file, required = true) {
  const s = await lstat(file);
  if (!s) { if (required) fail(`Dosya yok: ${file}`); return null; }
  if (s.isSymbolicLink() || !s.isFile()) fail(`Sıradan dosya bekleniyordu (bağlantı olamaz): ${file}`);
  return fs.readFile(file, 'utf8');
}
async function readJson(file, required = true) {
  const text = await readRegular(file, required);
  if (text === null) return null;
  try { return JSON.parse(text); } catch { fail(`Dosya okunamadı: ${file}`); }
}
async function listDir(dir) {
  const s = await lstat(dir);
  if (!s) return [];
  if (s.isSymbolicLink() || !s.isDirectory()) fail(`Klasör bekleniyordu, bağlantı ya da dosya var: ${dir}`);
  return (await fs.readdir(dir)).sort(byStr);
}
function parseJsonl(text, label) {
  const rows = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    let row;
    try { row = JSON.parse(line); } catch { fail(`${label}, satır ${i + 1}: JSON okunamadı.`); }
    if (!isObject(row)) fail(`${label}, satır ${i + 1}: satır nesne olmalı.`);
    rows.push({ line: i + 1, row });
  });
  return rows;
}
async function resolveFuture(p) {
  p = path.resolve(p);
  const rest = [];
  for (;;) {
    try { return path.join(await fs.realpath(p), ...rest); }
    catch (e) {
      if (e.code !== 'ENOENT') throw e;
      rest.unshift(path.basename(p));
      const up = path.dirname(p);
      if (up === p) throw e;
      p = up;
    }
  }
}
const inside = (file, dir) => file === dir || file.startsWith(dir + path.sep);
const safePath = (p) => typeof p === 'string' && p.length <= 512 && p.split('/').every(segment);
const ext = (p) => path.posix.extname(p).slice(1).toLowerCase();

/** Ülke onay dosyası: satır başına bir kitap ve ülke. Aynı kitap-ülke çifti iki kez geçemez. */
export function parseApprovals(text) {
  const out = [], seen = new Set();
  for (const { line, row } of parseJsonl(text, 'Ülke onayları')) {
    const where = `Ülke onayları, satır ${line}`;
    for (const k of Object.keys(row)) if (!APPROVAL_KEYS.has(k)) fail(`${where}: bilinmeyen alan ${k}.`);
    const m = typeof row.key === 'string' && row.key.match(/^([^:]+):([^:]+)$/);
    if (!m || !segment(m[1]) || !segment(m[2])) fail(`${where}: geçersiz kitap anahtarı ${JSON.stringify(row.key)}.`);
    if (typeof row.region !== 'string' || !REGION_RE.test(row.region))
      fail(`${where}: ülke iki büyük harfli kod olmalı (ör. "TR"); "tümü" gibi toplu onay yoktur.`);
    if (row.decision !== 'allow' && row.decision !== 'deny') fail(`${where}: karar "allow" ya da "deny" olmalı.`);
    if (typeof row.by !== 'string' || !row.by.trim()) fail(`${where}: onaylayanın adı (by) yazılmalı.`);
    if ('at' in row && (typeof row.at !== 'string' || !DATE_RE.test(row.at))) fail(`${where}: tarih YYYY-AA-GG biçiminde olmalı.`);
    if ('note' in row && typeof row.note !== 'string') fail(`${where}: not metin olmalı.`);
    const pair = `${row.key}|${row.region}`;
    if (seen.has(pair)) fail(`${where}: ${row.key} için ${row.region} kararı iki kez yazılmış.`);
    seen.add(pair);
    out.push({ line, key: row.key, region: row.region, decision: row.decision });
  }
  return out;
}

/** İsteğe bağlı dönem dosyası: yazar başına vefat yılı (miladi). */
export function parsePeriods(text) {
  const out = new Map();
  for (const { line, row } of parseJsonl(text, 'Dönem dosyası')) {
    const where = `Dönem dosyası, satır ${line}`;
    for (const k of Object.keys(row)) if (!PERIOD_KEYS.has(k)) fail(`${where}: bilinmeyen alan ${k}.`);
    if (typeof row.authorId !== 'string' || !row.authorId) fail(`${where}: yazar kimliği yazılmalı.`);
    if (!Number.isSafeInteger(row.deathYear) || row.deathYear < -3000 || row.deathYear > 2100) fail(`${where}: vefat yılı -3000 ile 2100 arasında tam sayı olmalı.`);
    if (out.has(row.authorId)) fail(`${where}: ${row.authorId} iki kez yazılmış.`);
    out.set(row.authorId, row.deathYear);
  }
  return out;
}

async function readRecords(intake) {
  const records = new Map();
  for (const source of await listDir(path.join(intake, 'records'))) {
    if (!segment(source)) continue;
    for (const name of await listDir(path.join(intake, 'records', source))) {
      if (!name.endsWith('.json')) continue;
      const r = await readJson(path.join(intake, 'records', source, name));
      if (!isObject(r) || r.source !== source || r.key !== `${source}:${name.slice(0, -5)}`) fail(`Alım kaydı geçersiz: records/${source}/${name}`);
      records.set(r.key, r);
    }
  }
  return records;
}

function readFileRef(ref, where) {
  if (!isObject(ref) || !safePath(ref.key) || !Number.isSafeInteger(ref.size) || ref.size <= 0 || typeof ref.sha256 !== 'string' || !SHA_RE.test(ref.sha256))
    fail(`Paket kaydı geçersiz: ${where}`);
  return { path: ref.key, size: ref.size, sha256: ref.sha256 };
}
const language = (v) => {
  const primary = typeof v === 'string' ? v.trim().toLowerCase().split(/[-_]/)[0] : '';
  return /^[a-z]{2,3}$/.test(primary) ? primary : '';
};
function pruneTree(nodes, used) {
  const out = [];
  for (const n of nodes ?? []) {
    const children = pruneTree(n.children, used);
    if (!used.has(n.id) && !children.length) continue;
    out.push(children.length ? { id: n.id, name: n.ad, children } : { id: n.id, name: n.ad });
  }
  return out;
}
const treeIds = (nodes, out = new Set()) => { for (const n of nodes ?? []) { out.add(n.id); treeIds(n.children, out); } return out; };

/**
 * Uygulama listesini üretir; hiçbir şey yazmaz.
 * @param {{ packageDir: string, intake: string, approvals: string, region?: string, periods?: string|null }} options
 *   `approvals` ve `periods` dosya içeriğidir (metin).
 * @returns {Promise<{ catalog: object, excluded: {key: string, reason: string}[], ignored: {line: number, key: string, reason: string}[] }>}
 */
export async function buildAppCatalog({ packageDir, intake, approvals, region = DEFAULT_REGION, periods = null }) {
  if (typeof region !== 'string' || !REGION_RE.test(region)) fail('Ülke iki büyük harfli kod olmalı (ör. TR).');
  const pub = await readJson(path.join(packageDir, 'books.public.json'));
  if (!isObject(pub) || pub.version !== 1 || pub.visibility !== 'public' || !Array.isArray(pub.books) || typeof pub.snapshot !== 'string' || !segment(pub.snapshot))
    fail('books.public.json geçersiz ya da sürümü desteklenmiyor.');
  const priv = await readJson(path.join(packageDir, 'books.private.json'), false);
  const privateKeys = new Set(Array.isArray(priv?.books) ? priv.books.map(b => b.key) : []);
  const authorsFile = await readJson(path.join(packageDir, 'authors.json'));
  const treeFile = await readJson(path.join(packageDir, 'categories.tr.json'));
  if (!Array.isArray(authorsFile?.authors) || treeFile?.version !== 1 || !Array.isArray(treeFile.tree)) fail('Paketteki authors.json ya da categories.tr.json geçersiz.');
  const records = await readRecords(intake);
  const rules = parseApprovals(approvals);
  const deathYear = periods ? parsePeriods(periods) : new Map();
  const categories = treeIds(treeFile.tree);

  const publicKeys = new Set();
  const decisionOf = new Map();
  for (const a of rules) if (a.region === region) decisionOf.set(a.key, a.decision);

  const books = [], excluded = [];
  for (const b of pub.books) {
    const where = `books.public.json → ${b?.key}`;
    const m = typeof b?.key === 'string' && b.key.match(/^([^:]+):([^:]+)$/);
    if (!m || !segment(m[1]) || !segment(m[2]) || publicKeys.has(b.key)) fail(`Paket kaydı geçersiz ya da tekrar ediyor: ${where}`);
    publicKeys.add(b.key);
    const source = m[1];
    if (privateKeys.has(b.key)) fail(`Tutarsızlık: ${b.key} hem açık hem kapalı listede. Hiçbir şey yazılmadı.`);
    if (typeof b.title !== 'string' || !b.title.trim()) fail(`Paket kaydında başlık yok: ${where}`);
    const file = readFileRef(b.file, where);
    const cover = readFileRef(b.cover, `${where} (kapak)`);
    // Açık bölümdeki yol: <önek…>/snapshots/<çekim>/<kaynak>/public/<dosya>
    for (const f of [file, cover]) {
      const parts = f.path.split('/').slice(-5);
      if (f.path.split('/').length < 6 || parts[0] !== 'snapshots' || parts[1] !== pub.snapshot || parts[2] !== source || parts[3] !== 'public')
        fail(`Tutarsızlık: ${b.key} açık bölüm dışında bir yolu gösteriyor (${f.path}).`);
    }
    const rec = records.get(b.key);
    if (!rec) fail(`Tutarsızlık: ${b.key} için alım kaydı yok.`);
    if (rec.decision !== 'public') fail(`Tutarsızlık: ${b.key} açık listede ama alım kaydında ${rec.decision}. Hiçbir şey yazılmadı.`);
    if (!isHttps(rec.evidenceUrl)) fail(`Tutarsızlık: ${b.key} için lisans kanıtı (https) yok.`);
    const license = normalizeLicense(rec.license);
    if (!license) fail(`Tutarsızlık: ${b.key} için lisans yazılmamış.`);
    if (b.category != null && !categories.has(b.category)) fail(`Tutarsızlık: ${b.key} ağaçta olmayan kategoride (${b.category}).`);
    if (b.authorId != null && typeof b.authorId !== 'string') fail(`Paket kaydı geçersiz: ${where}`);

    const format = ext(file.path);
    const decision = decisionOf.get(b.key);
    if (!READER_FORMATS.includes(format)) { excluded.push({ key: b.key, reason: 'format' }); continue; }
    if (decision === 'deny') { excluded.push({ key: b.key, reason: 'denied' }); continue; }
    if (decision !== 'allow') { excluded.push({ key: b.key, reason: 'no-approval' }); continue; }
    books.push({
      key: b.key, title: b.title.trim(), authorId: b.authorId ?? null, category: b.category ?? null,
      language: language(b.language), source, format,
      license: { id: license, name: LICENSE_NAMES[license] ?? (rec.license.trim() || license), evidenceUrl: rec.evidenceUrl },
      file, cover: COVER_FORMATS.includes(ext(cover.path)) ? cover : null,
    });
  }

  // Onay satırı açık listede olmayan kitabı gösteriyorsa listeye girmez, bildirilir.
  const ignored = [];
  for (const a of rules) {
    if (publicKeys.has(a.key)) continue;
    ignored.push({ line: a.line, key: a.key, reason: privateKeys.has(a.key) ? 'private' : 'unknown' });
  }

  books.sort((a, b) => byStr(a.key, b.key));
  excluded.sort((a, b) => byStr(a.key, b.key));
  const authorIds = new Set(books.map(b => b.authorId).filter(Boolean));
  const authors = authorsFile.authors.filter(a => authorIds.has(a.id)).map(a => ({
    id: a.id, name: a.name,
    variants: [...new Set((a.variants ?? []).filter(v => typeof v === 'string' && v !== a.name))].sort(byStr),
    deathYear: deathYear.get(a.id) ?? null,
  })).sort((a, b) => byStr(a.id, b.id));
  for (const id of authorIds) if (!authors.some(a => a.id === id)) fail(`Tutarsızlık: yazar ${id} authors.json içinde yok.`);
  const usedSources = new Set(books.map(b => b.source));
  const known = new Map(SOURCE_NAMES);
  const sources = [...SOURCE_NAMES.map(([id]) => id), ...[...usedSources].filter(s => !known.has(s)).sort(byStr)]
    .filter(id => usedSources.has(id)).map(id => ({ id, name: known.get(id) ?? id }));

  const catalog = {
    version: APP_CATALOG_VERSION, region, snapshot: pub.snapshot,
    sources, categories: pruneTree(treeFile.tree, new Set(books.map(b => b.category).filter(Boolean))), authors, books,
  };
  validateAppCatalog(catalog);
  return { catalog, excluded, ignored };
}

const CATALOG_KEYS = ['version', 'region', 'snapshot', 'sources', 'categories', 'authors', 'books'];
const BOOK_KEYS = ['key', 'title', 'authorId', 'category', 'language', 'source', 'format', 'license', 'file', 'cover'];
const sameKeys = (o, keys) => isObject(o) && Object.keys(o).length === keys.length && keys.every(k => k in o);

/** Sözleşme sürüm 1 denetimi. Uygulama tarafı aynı kuralları uygular; tutmayan liste hiç kullanılmaz. */
export function validateAppCatalog(c) {
  if (!sameKeys(c, CATALOG_KEYS) || c.version !== APP_CATALOG_VERSION) fail('Uygulama listesi: üst alanlar ya da sürüm geçersiz.');
  if (!REGION_RE.test(c.region) || !segment(c.snapshot)) fail('Uygulama listesi: ülke ya da çekim adı geçersiz.');
  for (const k of ['sources', 'categories', 'authors', 'books']) if (!Array.isArray(c[k])) fail(`Uygulama listesi: ${k} dizi olmalı.`);
  const sources = new Set(), cats = new Set(), authors = new Set(), keys = new Set();
  for (const s of c.sources) {
    if (!sameKeys(s, ['id', 'name']) || !segment(s.id) || typeof s.name !== 'string' || !s.name || sources.has(s.id)) fail('Uygulama listesi: kaynak geçersiz.');
    sources.add(s.id);
  }
  const walk = (nodes) => {
    for (const n of nodes) {
      const ok = isObject(n) && segment(n.id) && typeof n.name === 'string' && n.name && !cats.has(n.id)
        && (sameKeys(n, ['id', 'name']) || (sameKeys(n, ['id', 'name', 'children']) && Array.isArray(n.children) && n.children.length));
      if (!ok) fail('Uygulama listesi: kategori geçersiz.');
      cats.add(n.id);
      if (n.children) walk(n.children);
    }
  };
  walk(c.categories);
  for (const a of c.authors) {
    if (!sameKeys(a, ['id', 'name', 'variants', 'deathYear']) || typeof a.id !== 'string' || !a.id || typeof a.name !== 'string' || authors.has(a.id)
      || !Array.isArray(a.variants) || a.variants.some(v => typeof v !== 'string') || (a.deathYear !== null && !Number.isSafeInteger(a.deathYear)))
      fail('Uygulama listesi: yazar geçersiz.');
    authors.add(a.id);
  }
  const fileOk = (f) => sameKeys(f, ['path', 'size', 'sha256']) && safePath(f.path) && Number.isSafeInteger(f.size) && f.size > 0 && SHA_RE.test(f.sha256);
  for (const b of c.books) {
    const where = `Uygulama listesi: kitap ${b?.key}`;
    if (!sameKeys(b, BOOK_KEYS) || typeof b.key !== 'string' || keys.has(b.key) || typeof b.title !== 'string' || !b.title) fail(`${where} geçersiz.`);
    keys.add(b.key);
    if (b.authorId !== null && !authors.has(b.authorId)) fail(`${where}: yazar listede yok.`);
    if (b.category !== null && !cats.has(b.category)) fail(`${where}: kategori listede yok.`);
    if (!sources.has(b.source) || b.key.split(':')[0] !== b.source) fail(`${where}: kaynak listede yok.`);
    if (typeof b.language !== 'string' || (b.language && !/^[a-z]{2,3}$/.test(b.language))) fail(`${where}: dil geçersiz.`);
    if (!READER_FORMATS.includes(b.format) || !fileOk(b.file) || ext(b.file.path) !== b.format) fail(`${where}: dosya ya da biçim geçersiz.`);
    if (b.cover !== null && (!fileOk(b.cover) || !COVER_FORMATS.includes(ext(b.cover.path)))) fail(`${where}: kapak geçersiz.`);
    if (!sameKeys(b.license, ['id', 'name', 'evidenceUrl']) || !b.license.id || normalizeLicense(b.license.id) !== b.license.id
      || typeof b.license.name !== 'string' || !b.license.name || !isHttps(b.license.evidenceUrl)) fail(`${where}: lisans ya da kanıt geçersiz.`);
  }
  return c;
}

/** Listeyi üretip tek dosyaya yazar (geçici dosya + yeniden adlandırma). Çıktı girdi klasörlerinin içinde olamaz. */
export async function writeAppCatalog({ packageDir, intake, approvalsFile, output, region = DEFAULT_REGION, periodsFile = null }) {
  packageDir = await fs.realpath(packageDir);
  intake = await fs.realpath(intake);
  output = await resolveFuture(output);
  for (const dir of [packageDir, intake]) if (inside(output, dir)) fail('Çıktı dosyası paket ya da alım klasörünün içinde olamaz.');
  const approvals = await readRegular(approvalsFile);
  const periods = periodsFile ? await readRegular(periodsFile) : null;
  const result = await buildAppCatalog({ packageDir, intake, approvals, region, periods });
  const existing = await lstat(output);
  if (existing && (existing.isSymbolicLink() || !existing.isFile())) fail(`Çıktı yolu sıradan dosya değil: ${output}`);
  await fs.mkdir(path.dirname(output), { recursive: true });
  const bytes = json(result.catalog);
  const tmp = `${output}.${randomUUID()}.partial`;
  await fs.writeFile(tmp, bytes, { flag: 'wx' });
  try { await fs.rename(tmp, output); } catch (e) { await fs.unlink(tmp).catch(() => {}); throw e; }
  return { ...result, output, bytes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const [command, ...rest] = process.argv.slice(2);
    const pos = [], opt = {};
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === '--region' || rest[i] === '--periods') { if (!rest[i + 1]) fail(`${rest[i]} için değer yazılmamış.`); opt[rest[i].slice(2)] = rest[++i]; }
      else pos.push(rest[i]);
    }
    if (command !== 'build' || pos.length !== 4) fail('Kullanım: app-catalog.mjs build <paket> <alım> <ülke-onayları.jsonl> <çıktı.json> [--region TR] [--periods <dosya.jsonl>]');
    const region = opt.region ?? DEFAULT_REGION;
    const r = await writeAppCatalog({ packageDir: pos[0], intake: pos[1], approvalsFile: pos[2], output: pos[3], region, periodsFile: opt.periods ?? null });
    const count = (reason) => r.excluded.filter(x => x.reason === reason).length;
    const size = r.catalog.books.reduce((n, b) => n + b.file.size, 0);
    console.log(`Ülke: ${region} · Listeye giren kitap: ${r.catalog.books.length} · Toplam boyut: ${(size / 1048576).toFixed(1)} MB`);
    console.log(`Dışarıda kalan: ${region} onayı yok ${count('no-approval')}, reddedilen ${count('denied')}, okuyucunun açmadığı biçim ${count('format')}`);
    for (const x of r.ignored) console.log(`  Onay satırı ${x.line} kullanılmadı (${x.reason === 'private' ? 'kapalı arşiv kitabı' : 'pakette olmayan kitap'}): ${x.key}`);
    if (!r.catalog.books.length) console.log('Uyarı: liste boş; Keşfet ekranı boş görünür.');
    console.log(`Liste: ${r.output}`);
    console.log(`SHA-256: ${createHash('sha256').update(r.bytes).digest('hex')}`);
    console.log(`Açık bölümdeki yolu: ${catalogObjectPath(region)}`);
    console.log('Hiçbir yere yükleme yapılmadı.');
  } catch (error) { console.error(`Uygulama listesi hazırlanamadı: ${error.message}`); process.exitCode = 1; }
}
