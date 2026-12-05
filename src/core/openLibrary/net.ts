// Açık Kitaplık ağ kapısı (LOM-103). Kitaplık için ağa çıkan her şey buradan geçer; JS yalnız Rust
// komutlarını çağırır (CSP dış adrese `fetch` izni vermez, adres ve dosya adı Rust'ta kurulur).
//
// Kurallar:
//  - Açık Kitaplık ayarlardan kapalıysa HİÇBİR komut çağrılmaz (`OpenLibraryDisabledError`).
//  - Bu modül kendiliğinden çağrı yapmaz; arayüz yalnız kullanıcı düğmeye basınca çağırır.
//  - Liste `parseCatalog` denetiminden geçmeden kullanılmaz; inen dosya `checkDownload`dan geçmeden
//    rafa alınmaz.
// Asıl adres yanıt vermezse yedek adresleri Rust sırayla dener (`mirror: true`).

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { checkDownload, downloadRequestOf, type DownloadCheck } from "./book";
import { parseCatalog, type CatalogError } from "./catalog";
import {
  OPEN_LIBRARY_REGION,
  type Catalog,
  type CatalogBook,
  type CatalogFetchResult,
  type DownloadProgress,
  type DownloadResult,
} from "./types";

export const PROGRESS_EVENT = "open-library:progress";

/** Açık Kitaplık kapalıyken çağrı denendi; ağa çıkılmadı. */
export class OpenLibraryDisabledError extends Error {
  constructor() {
    super("Açık Kitaplık kapalı");
    this.name = "OpenLibraryDisabledError";
  }
}

/** Liste geldi ama kullanılamaz (bozuk, sürümü bilinmiyor, başka ülkenin). */
export class CatalogRejectedError extends Error {
  constructor(
    readonly code: CatalogError,
    detail: string,
  ) {
    super(detail);
    this.name = "CatalogRejectedError";
  }
}

/** İnen dosya denetimden geçmedi; rafa eklenmez. */
export class DownloadRejectedError extends Error {
  constructor(readonly reason: Exclude<DownloadCheck, { ok: true }>["reason"]) {
    super(`İnen dosya kabul edilmedi (${reason})`);
    this.name = "DownloadRejectedError";
  }
}

/** Tauri bağımlılıkları; testte sahtesi verilir. */
export interface NetDeps {
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  listen<T>(event: string, handler: (payload: T) => void): Promise<() => void>;
}

const tauriDeps: NetDeps = {
  invoke: (cmd, args) => invoke(cmd, args),
  listen: (event, handler) => listen(event, (e) => handler(e.payload as never)),
};

export interface CatalogLoad {
  catalog: Catalog;
  /** Yedek adresten geldi. */
  mirror: boolean;
}

export interface BookDownload {
  result: DownloadResult;
  /** Kullanıcı durdurdu; yarım dosya korunur, kitap rafa eklenmez. */
  cancelled: boolean;
}

export interface OpenLibraryNet {
  /** Adres listesi dolu mu (ağa çıkmaz; ayar kapalıysa false). */
  configured(): Promise<boolean>;
  /** Listeyi getir ve denetle. */
  loadCatalog(): Promise<CatalogLoad>;
  /** Kitabı indir; sağlam inmediyse `DownloadRejectedError`. */
  download(book: Pick<CatalogBook, "file" | "format">, requestId: string, onProgress?: (received: number, total: number) => void): Promise<BookDownload>;
  /** Süren indirmeyi durdur (ayar kapalıyken de çağrılabilir: yalnız durdurur, ağa çıkmaz). */
  cancel(requestId: string): Promise<void>;
}

/**
 * Ağ kapısını kur. `isEnabled` her çağrıda sorulur: ayar kapatılınca bir sonraki çağrı ağa
 * çıkmadan reddedilir.
 */
export function createOpenLibraryNet(isEnabled: () => boolean, deps: NetDeps = tauriDeps, region: string = OPEN_LIBRARY_REGION): OpenLibraryNet {
  const guard = () => {
    if (!isEnabled()) throw new OpenLibraryDisabledError();
  };
  return {
    async configured() {
      if (!isEnabled()) return false;
      try {
        return (await deps.invoke<boolean>("open_library_configured")) === true;
      } catch {
        return false;
      }
    },
    async loadCatalog() {
      guard();
      const r = await deps.invoke<CatalogFetchResult>("open_library_catalog");
      const parsed = parseCatalog(typeof r?.body === "string" ? r.body : null, region);
      if (!parsed.ok) throw new CatalogRejectedError(parsed.error, parsed.detail);
      return { catalog: parsed.catalog, mirror: r.mirror === true };
    },
    async download(book, requestId, onProgress) {
      guard();
      const unlisten = onProgress
        ? await deps.listen<DownloadProgress>(PROGRESS_EVENT, (p) => {
            if (p && p.requestId === requestId) onProgress(p.received, p.total);
          })
        : null;
      try {
        const result = await deps.invoke<DownloadResult>("open_library_download", { requestId, book: downloadRequestOf(book) });
        if (result?.cancelled) return { result, cancelled: true };
        const check = checkDownload(book, result);
        if (!check.ok) throw new DownloadRejectedError(check.reason);
        return { result, cancelled: false };
      } finally {
        unlisten?.();
      }
    },
    async cancel(requestId) {
      await deps.invoke("open_library_cancel", { requestId }).catch(() => {});
    },
  };
}
