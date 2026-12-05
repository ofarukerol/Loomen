import { useTranslation } from "react-i18next";
import { ExternalLink } from "lucide-react";

/** Kaynak, lisans ve kanıt satırları; kitap sayfası ile kitap bilgisi penceresi ortak kullanır. */
export function OriginFields({
  source,
  license,
  evidenceUrl,
  rows = [],
}: {
  source: string;
  license: string;
  evidenceUrl: string;
  /** Öncesine eklenecek satırlar: [etiket, değer]. */
  rows?: [string, string][];
}) {
  const { t } = useTranslation();
  const openEvidence = async () => {
    // Kanıt sayfası tarayıcıda açılır; yalnız kullanıcı basınca.
    try {
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl(evidenceUrl);
    } catch (e) {
      console.warn("[open-library] kanıt sayfası açılamadı:", e);
    }
  };
  return (
    <dl className="lo-disc-fields" data-origin-fields>
      {rows.map(([k, v]) => (
        <div key={k} className="lo-disc-fields__row">
          <dt>{k}</dt>
          <dd dir="auto">{v}</dd>
        </div>
      ))}
      <div className="lo-disc-fields__row">
        <dt>{t("library.discover.field.source")}</dt>
        <dd dir="auto">{source}</dd>
      </div>
      <div className="lo-disc-fields__row">
        <dt>{t("library.discover.field.license")}</dt>
        <dd dir="auto">{license}</dd>
      </div>
      <div className="lo-disc-fields__row">
        <dt>{t("library.discover.field.evidence")}</dt>
        <dd>
          <span className="lo-disc-fields__url" dir="ltr">
            {evidenceUrl}
          </span>
          <button type="button" className="lo-lib-iconbtn" onClick={() => void openEvidence()} title={t("library.discover.openEvidence")} aria-label={t("library.discover.openEvidence")}>
            <ExternalLink size={14} strokeWidth={2} />
          </button>
        </dd>
      </div>
    </dl>
  );
}
