import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import type { Book } from "../../../core/library";
import { useModalLayer } from "../../../store/useAppStore";
import { GeneratedCover } from "./GeneratedCover";
import { languageLabel } from "./labels";
import { OriginFields } from "./OriginFields";

/**
 * Raftaki kitabın bilgisi (LOM-103, K7): Açık Kitaplık'tan inen kitapta kaynak, lisans ve kanıt.
 * Bilgi kitabın kaydından (`origin`) gelir; ağ gerekmez, çevrimdışı çalışır.
 */
export function BookInfoDialog({ book, cover, onClose }: { book: Book; cover?: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const closeRef = useRef<HTMLButtonElement>(null);
  useModalLayer();

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const o = book.origin;
  const rows: [string, string][] = [];
  if (book.author) rows.push([t("library.discover.field.author"), book.author]);
  if (o?.category) rows.push([t("library.discover.field.category"), o.category]);
  if (o?.language) rows.push([t("library.discover.field.language"), languageLabel(o.language, i18n.language, t)]);
  rows.push([t("library.discover.field.format"), book.format.toUpperCase()]);

  return createPortal(
    <div className="lo-modal" onClick={onClose}>
      <div className="lo-disc-page lo-disc-info" role="dialog" aria-modal="true" aria-labelledby="lo-disc-info-title" onClick={(e) => e.stopPropagation()}>
        <button ref={closeRef} type="button" className="lo-lib-iconbtn lo-disc-page__close" onClick={onClose} aria-label={t("library.close")}>
          <X size={18} strokeWidth={2} />
        </button>
        <div className="lo-disc-page__cover">
          {cover ? <img src={cover} alt="" draggable={false} /> : <GeneratedCover title={book.title} author={book.author} category={o?.category} seed={o?.key ?? book.id} />}
        </div>
        <div className="lo-disc-page__body">
          <div className="lo-disc-page__eyebrow">{t("library.info.title")}</div>
          <h2 id="lo-disc-info-title" className="lo-disc-page__title" dir="auto">
            {book.title}
          </h2>
          {o ? (
            <OriginFields source={o.sourceName} license={o.license.name} evidenceUrl={o.license.evidenceUrl} rows={rows} />
          ) : (
            <p className="lo-disc-page__note">{t("library.info.manual")}</p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
