// Katalog kitabından rafa ve ağ kapısı testi (LOM-103; K1, K4, K6, K7): kayıtta kaynak/lisans,
// eski kayıt aynı metni üretir, bozuk sonuç rafa girmez, ayar kapalıyken hiçbir komut çağrılmaz.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decodeBook, decodeOrigin, encodeBook } from "../library/codec";
import { isRtlEpub } from "../library/epub";
import { bookFileName, newBook } from "../library/model";
import { bookFromCatalog, checkDownload, downloadRequestOf, libraryFileOf, originOf, suggestedFileName } from "../openLibrary/book";
import { indexCatalog, parseCatalog } from "../openLibrary/catalog";
import {
  CatalogRejectedError,
  DownloadRejectedError,
  OpenLibraryDisabledError,
  PROGRESS_EVENT,
  createOpenLibraryNet,
  type NetDeps,
} from "../openLibrary/net";
import type { DownloadResult } from "../openLibrary/types";

let fails = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "✓" : "✗"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) fails++;
}

const exampleText = readFileSync(join(process.cwd(), "scripts/open-library/app-catalog.example.json"), "utf8");
const parsed = parseCatalog(exampleText);
if (!parsed.ok) {
  console.error("örnek liste okunamadı", parsed.detail);
  process.exit(1);
}
const idx = indexCatalog(parsed.catalog);
const ar = idx.byKey.get("openiti:ornek-2")!;
const tr = idx.byKey.get("gutenberg:ornek-1")!;

// ── Kaynak bilgisi ──
const origin = originOf(idx, ar);
check("kaynak adı ve lisans", origin.sourceName === "OpenITI" && origin.license.name === "CC BY-SA" && origin.license.evidenceUrl.startsWith("https://"));
check("kategori adı ve dil", origin.category === "Hadis Metinleri" && origin.language === "ar" && origin.snapshot === "ornek-cekim-1");

// ── Kayıt ──
const now = 1_700_000_000_000;
const b = bookFromCatalog(idx, ar, "Kütüphane/Kitap.md", now);
check("kimlik özetin ilk 16 hanesi", b.id === ar.file.sha256.slice(0, 16) && b.hash === ar.file.sha256);
check("başlık, yazar, biçim, boyut", b.title === ar.title && b.author === "Kurgusal Muhaddis" && b.format === "epub" && b.size === ar.file.size);
check("asıl dosya adı başlıktan", b.fileName === `${ar.title}.epub`);
check("kayıtta kaynak", b.origin?.key === "openiti:ornek-2");
const text = encodeBook(b);
const back = decodeBook(text);
check("kaynak kayıtta gidip gelir", !!back && JSON.stringify(back.origin) === JSON.stringify(b.origin));
check("kaynaklı kayıt aynı metni üretir", !!back && encodeBook(back) === text);
check("kaynak alanı kayıtta sonda", text.indexOf('"origin"') > text.indexOf('"highlights"'));

// Eski kayıt (kaynaksız) aynı metni üretir.
const old = newBook({ hash: "a".repeat(64), size: 10, fileName: "x.pdf", format: "pdf", notePath: "Kütüphane/X.md", title: "X" }, now);
const oldText = encodeBook(old);
check("eski kayıtta origin alanı yazılmaz", !oldText.includes("origin"));
check("eski kayıt aynı metni üretir", encodeBook(decodeBook(oldText)!) === oldText);

// Bozuk kaynak bilgisi → kayıt bozuk (üstüne yazılmaz, sessizce silinmez).
const broken = JSON.parse(text);
broken.book.origin.license.evidenceUrl = "http://x";
check("https olmayan kanıt → kayıt okunmaz", decodeBook(JSON.stringify(broken)) === null);
const broken2 = JSON.parse(text);
broken2.book.origin = "OpenITI";
check("nesne olmayan kaynak → kayıt okunmaz", decodeBook(JSON.stringify(broken2)) === null);
check("kaynak yok → undefined", decodeOrigin(undefined) === undefined);
check("bilinmeyen tür → null", decodeOrigin({ ...origin, kind: "x" }) === null);
check("anahtar biçimi denetlenir", decodeOrigin({ ...origin, key: "boşluklu anahtar" }) === null);

check("güvenli dosya adı", suggestedFileName({ title: "../a/b:c", format: "pdf" }) === "a b c.pdf");
check("boş başlıkta dosya adı", suggestedFileName({ title: " ", format: "epub" }) === "kitap.epub");

// ── İndirme sonucu denetimi (K4) ──
const id = ar.file.sha256.slice(0, 16);
const good: DownloadResult = { id, file: libraryFileOf(ar), size: ar.file.size, received: ar.file.size, resumed: false, already: false, cancelled: false };
check("okuyucunun aradığı ad", libraryFileOf(ar) === bookFileName({ hash: ar.file.sha256, format: "epub" }));
check("sağlam sonuç kabul", checkDownload(ar, good).ok);
const reason = (r: DownloadResult | null) => {
  const c = checkDownload(ar, r);
  return c.ok ? "ok" : c.reason;
};
check("başka kimlik reddedilir", reason({ ...good, id: "0".repeat(16) }) === "id");
check("eksik boyut reddedilir", reason({ ...good, size: ar.file.size - 1 }) === "size");
check("okuyucunun bulamayacağı ad reddedilir", reason({ ...good, file: `${id}.epub` }) === "file-name");
check("durdurulan indirme rafa girmez", reason({ ...good, cancelled: true }) === "cancelled");
check("boş sonuç reddedilir", reason(null) === "invalid");
check("istek yalnız yol/boyut/özet/biçim", JSON.stringify(Object.keys(downloadRequestOf(ar))) === JSON.stringify(["path", "size", "sha256", "format"]));

// ── Ağ kapısı (K1, K6) ──
interface Call {
  cmd: string;
  args?: Record<string, unknown>;
}
function fakeDeps(answers: Record<string, unknown>) {
  const calls: Call[] = [];
  const listeners: ((p: unknown) => void)[] = [];
  let unlistened = 0;
  const deps: NetDeps = {
    async invoke<T>(cmd: string, args?: Record<string, unknown>) {
      calls.push({ cmd, args });
      const a = answers[cmd];
      if (a instanceof Error) throw a;
      if (typeof a === "function") return (a as (x?: Record<string, unknown>) => T)(args);
      return a as T;
    },
    async listen<T>(event: string, handler: (p: T) => void) {
      calls.push({ cmd: `listen:${event}` });
      listeners.push(handler as (p: unknown) => void);
      return () => void unlistened++;
    },
  };
  return { deps, calls, emit: (p: unknown) => listeners.forEach((l) => l(p)), unlistened: () => unlistened };
}

async function main() {
  // Kapalıyken hiçbir komut çağrılmaz.
  {
    const f = fakeDeps({ open_library_catalog: { body: exampleText, mirror: false }, open_library_configured: true });
    const net = createOpenLibraryNet(() => false, f.deps);
    let err: unknown = null;
    try {
      await net.loadCatalog();
    } catch (e) {
      err = e;
    }
    check("kapalıyken liste istenmez", err instanceof OpenLibraryDisabledError);
    err = null;
    try {
      await net.download(ar, "r1");
    } catch (e) {
      err = e;
    }
    check("kapalıyken indirilmez", err instanceof OpenLibraryDisabledError);
    check("kapalıyken 'ayarlandı mı' false", (await net.configured()) === false);
    check("kapalıyken HİÇBİR çağrı yok", f.calls.length === 0, JSON.stringify(f.calls));
    await net.cancel("r1");
    check("durdurma yalnız durdurur", f.calls.length === 1 && f.calls[0].cmd === "open_library_cancel");
  }
  // Ayar sonradan kapatılınca bir sonraki çağrı reddedilir.
  {
    let on = true;
    const f = fakeDeps({ open_library_catalog: { body: exampleText, mirror: false } });
    const net = createOpenLibraryNet(() => on, f.deps);
    await net.loadCatalog();
    on = false;
    await net.loadCatalog().catch(() => {});
    check("ayar kapatılınca sonraki çağrı ağa çıkmaz", f.calls.filter((c) => c.cmd === "open_library_catalog").length === 1);
  }
  // Liste: denetim, yedek adres bilgisi, başka ülke reddi.
  {
    const f = fakeDeps({ open_library_catalog: { body: exampleText, mirror: true }, open_library_configured: true });
    const net = createOpenLibraryNet(() => true, f.deps);
    const r = await net.loadCatalog();
    check("liste denetlenip gelir", r.catalog.books.length === 2);
    check("yedek adresten geldiği bildirilir", r.mirror === true);
    check("ayarlandı mı", (await net.configured()) === true);
    const de = JSON.parse(exampleText);
    de.region = "DE";
    const g = fakeDeps({ open_library_catalog: { body: JSON.stringify(de), mirror: false } });
    let err: unknown = null;
    try {
      await createOpenLibraryNet(() => true, g.deps).loadCatalog();
    } catch (e) {
      err = e;
    }
    check("başka ülkenin listesi kullanılmaz", err instanceof CatalogRejectedError && err.code === "region");
    const h = fakeDeps({ open_library_catalog: { body: "<html>", mirror: false } });
    err = null;
    try {
      await createOpenLibraryNet(() => true, h.deps).loadCatalog();
    } catch (e) {
      err = e;
    }
    check("bozuk liste kullanılmaz", err instanceof CatalogRejectedError && err.code === "json");
    const k = fakeDeps({ open_library_configured: new Error("komut yok") });
    check("komut hatasında 'ayarlanmadı'", (await createOpenLibraryNet(() => true, k.deps).configured()) === false);
  }
  // İndirme: istek, ilerleme süzgeci, denetim.
  {
    let fx: ReturnType<typeof fakeDeps>;
    fx = fakeDeps({
      open_library_download: () => {
        fx.emit({ requestId: "başka", received: 1, total: 9 });
        fx.emit({ requestId: "r2", received: 5, total: ar.file.size });
        return good;
      },
    });
    const seen: number[] = [];
    const net = createOpenLibraryNet(() => true, fx.deps);
    const r = await net.download(ar, "r2", (rec) => seen.push(rec));
    check("sağlam indirme", !r.cancelled && r.result.id === id);
    const call = fx.calls.find((c) => c.cmd === "open_library_download");
    check("istek kimliği ve kitap Rust'a gider", call?.args?.requestId === "r2" && JSON.stringify(call?.args?.book) === JSON.stringify(downloadRequestOf(ar)));
    check("ilerleme olayına abone olunur", fx.calls.some((c) => c.cmd === `listen:${PROGRESS_EVENT}`));
    check("yalnız kendi isteğinin ilerlemesi", JSON.stringify(seen) === JSON.stringify([5]));
    check("abonelik kapanır", fx.unlistened() === 1);

    const bad = fakeDeps({ open_library_download: { ...good, file: `${id}.epub` } });
    let err: unknown = null;
    try {
      await createOpenLibraryNet(() => true, bad.deps).download(ar, "r3", () => {});
    } catch (e) {
      err = e;
    }
    check("okuyucunun bulamayacağı dosya rafa girmez", err instanceof DownloadRejectedError && err.reason === "file-name");
    check("hata olunca da abonelik kapanır", bad.unlistened() === 1);

    const cancelled = fakeDeps({ open_library_download: { ...good, cancelled: true, received: 10 } });
    const c = await createOpenLibraryNet(() => true, cancelled.deps).download(ar, "r4");
    check("durdurulan indirme hata değil, rafa da girmez", c.cancelled === true);

    const failing = fakeDeps({ open_library_download: new Error("Kitabın boyutu ya da özeti tutmadı") });
    err = null;
    try {
      await createOpenLibraryNet(() => true, failing.deps).download(tr, "r5");
    } catch (e) {
      err = e;
    }
    check("Rust'ın bozuk dosya hatası yukarı iletilir", err instanceof Error && /özeti/.test(err.message));
  }

  // ── Sağdan sola kararı (EpubView kuralı) ──
  check("spine rtl → sağdan sola", isRtlEpub({ direction: "rtl", language: "en" }));
  check("spine ltr dil koduna üstün", !isRtlEpub({ direction: "ltr", language: "ar" }));
  check("yön yoksa Arapça dil kodu", isRtlEpub({ language: "ar" }) && isRtlEpub({ language: "ar-SA" }) && isRtlEpub({ language: "fa" }));
  check("Türkçe soldan sağa", !isRtlEpub({ language: "tr" }) && !isRtlEpub({}));
  check("'arn' gibi benzer kod rtl değil", !isRtlEpub({ language: "arn" }));
  check("yapı yokken soldan sağa", !isRtlEpub(null) && !isRtlEpub(undefined));

  if (fails) {
    console.error(`\n${fails} kontrol başarısız`);
    process.exit(1);
  }
  console.log("\nAçık Kitaplık kitap kaydı ve ağ kapısı: tüm kontroller geçti");
}

void main();
