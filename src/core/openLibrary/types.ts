// Açık Kitaplık türleri (LOM-103) — uygulamanın okuduğu kitap listesi, sözleşme sürüm 1.
//
// Listeyi `scripts/open-library/app-catalog.mjs` üretir; açık bölümün köküne elle yüklenir ve
// Rust komutu (`open_library_catalog`) ham metin olarak getirir. Alanlar ve kurallar oradaki
// `validateAppCatalog` ile aynıdır; tutmayan liste hiç kullanılmaz (bkz. catalog.ts).
//
// Liste ülkeye özeldir: her kitap yalnız listenin `region` alanındaki ülke için açıkça onaylanmıştır.
// Uygulama ilk sürümde yalnız Türkiye listesini kabul eder; başka ülkenin listesi (ya da onayı)
// Türkiye için geçerli sayılmaz.

export const OPEN_LIBRARY_CATALOG_VERSION = 1;
/** Uygulamanın kabul ettiği tek ülke (ilk yayın Türkiye). */
export const OPEN_LIBRARY_REGION = "TR";
/** Okuyucunun açtığı biçimler. */
export const OPEN_LIBRARY_FORMATS = ["epub", "pdf"] as const;
export type OpenLibraryFormat = (typeof OPEN_LIBRARY_FORMATS)[number];
/** Kapak resmi biçimleri (Keşfet uzak kapak göstermez; yalnız sözleşme denetimi için). */
export const OPEN_LIBRARY_COVER_FORMATS = ["png", "jpg", "jpeg"] as const;

export interface CatalogSource {
  id: string;
  name: string;
}

export interface CatalogCategory {
  id: string;
  name: string;
  children?: CatalogCategory[];
}

export interface CatalogAuthor {
  id: string;
  name: string;
  /** Başka yazımlar (ör. Arapça ad); aramada kullanılır. */
  variants: string[];
  /** Vefat yılı (miladi); dönem süzgeci buna dayanır. Bilinmiyorsa null. */
  deathYear: number | null;
}

export interface CatalogLicense {
  id: string;
  name: string;
  /** Lisansın kanıtı (https). */
  evidenceUrl: string;
}

/** Açık bölümün köküne göre dosya. */
export interface CatalogFile {
  path: string;
  size: number;
  sha256: string;
}

export interface CatalogBook {
  /** `<kaynak>:<kimlik>` */
  key: string;
  title: string;
  authorId: string | null;
  category: string | null;
  /** ISO dil kodu ("ar", "tr"…); bilinmiyorsa boş. */
  language: string;
  source: string;
  format: OpenLibraryFormat;
  license: CatalogLicense;
  file: CatalogFile;
  cover: CatalogFile | null;
}

export interface Catalog {
  version: 1;
  region: string;
  snapshot: string;
  sources: CatalogSource[];
  categories: CatalogCategory[];
  authors: CatalogAuthor[];
  books: CatalogBook[];
}

/** Rust `open_library_download` isteği (KitapIstegi). */
export interface DownloadRequest {
  path: string;
  size: number;
  sha256: string;
  format: OpenLibraryFormat;
}

/** Rust `open_library_download` sonucu (IndirmeSonucu). */
export interface DownloadResult {
  id: string;
  file: string;
  size: number;
  received: number;
  resumed: boolean;
  already: boolean;
  cancelled: boolean;
}

/** Rust `open_library_catalog` sonucu (KatalogSonucu). */
export interface CatalogFetchResult {
  body: string;
  /** Asıl adres yanıt vermedi, yedekten geldi. */
  mirror: boolean;
}

/** `open-library:progress` olayı. */
export interface DownloadProgress {
  requestId: string;
  received: number;
  total: number;
}
