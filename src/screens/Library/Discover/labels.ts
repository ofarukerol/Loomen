// Keşfet etiketleri (LOM-103): dil adı ve dönem adı arayüz dilinde.
import type { TFunction } from "i18next";
import { periodCentury, UNKNOWN_PERIOD } from "../../../core/openLibrary";

/** Dil kodunun arayüz dilindeki adı ("ar" → "Arapça"); bilinmiyorsa kodun kendisi. */
export function languageLabel(code: string, uiLang: string, t: TFunction): string {
  if (!code) return t("library.discover.unknownLanguage");
  try {
    const name = new Intl.DisplayNames([uiLang], { type: "language" }).of(code);
    if (name && name !== code) return name.charAt(0).toLocaleUpperCase(uiLang) + name.slice(1);
  } catch {
    /* eski motor: kod gösterilir */
  }
  return code.toUpperCase();
}

/** Dönem kimliğinin adı: "c9" → "9. yüzyıl", "c-4" → "MÖ 4. yüzyıl". */
export function periodLabel(id: string, t: TFunction): string {
  if (id === UNKNOWN_PERIOD) return t("library.discover.period.unknown");
  const c = periodCentury(id);
  if (c === null) return t("library.discover.period.unknown");
  return c > 0 ? t("library.discover.period.century", { n: c }) : t("library.discover.period.centuryBc", { n: -c });
}
