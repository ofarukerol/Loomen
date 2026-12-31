// Google Takvim eşitleme sonucu (LOM-117) — yetki hatası tanıma ve durum kararı. Saf modül.

const AUTH_RE = /invalid_grant|\b401\s+Unauthorized|\b(?:status|http|code)[\s:=]*401\b|\(\s*401\s*\)|UNAUTHENTICATED|invalid credentials|unauthorized_client/i;

/** Hata, Google bağlantısının/yetkisinin bittiğini mi gösteriyor (yeniden bağlanmadan düzelmez)? */
export function isGcalAuthError(e: unknown): boolean {
  if (e == null) return false;
  const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  return AUTH_RE.test(msg);
}

const CAL = "https://www.googleapis.com/auth/calendar";

/**
 * Google birden çok izin istenince her birine ayrı onay kutusu gösterir; kullanıcı etkinlik iznini
 * işaretlemeden dönebilir. Google'ın döndürdüğü izin listesi etkinlik okuma-yazmayı kapsıyor mu?
 * Eski sürümlerin geniş izni (auth/calendar) de yeter. Liste boşsa karar verilemez, geçerli sayılır.
 */
export function hasGcalEventScope(granted: string | null | undefined): boolean {
  const scopes = (granted ?? "").split(/\s+/).filter(Boolean);
  return scopes.length === 0 || scopes.includes(CAL) || scopes.includes(`${CAL}.events`);
}

export interface GcalSyncResult {
  pushTotal: number;
  pushFailed: number;
  firstPushError: string | null;
  pullError: string | null;
}

export type GcalSyncCode = "synced" | "authExpired" | "partial";

export function gcalSyncStatus(r: GcalSyncResult): { code: GcalSyncCode; detail?: string } {
  if (isGcalAuthError(r.firstPushError) || isGcalAuthError(r.pullError)) return { code: "authExpired" };
  if (r.pullError || r.pushFailed > 0) return { code: "partial", detail: r.firstPushError ?? r.pullError ?? undefined };
  return { code: "synced" };
}

/**
 * Takvim okuması bitince gösterilecek durum. Okuma yalnız kendi yazdığı uyarıyı değiştirir ve
 * kaldırır; eşitlemenin (yazmanın) uyarısına dokunmaz. `error` null ise okuma başarılıdır.
 */
export function gcalStatusAfterPull(current: string | null, ownError: string | null, error: string | null): string | null {
  const own = current !== null && current === ownError;
  if (error === null) return own || current === "authExpired" ? null : current;
  return own || current === null || current === "synced" ? error : current;
}

/** İstenen görev yokken eski eşleme doluysa yetim silme yapılmaz (okuma boş kaldıysa hepsini silmesin). */
export function shouldSkipOrphanDelete(desiredCount: number, prevCount: number): boolean {
  return desiredCount === 0 && prevCount > 0;
}
