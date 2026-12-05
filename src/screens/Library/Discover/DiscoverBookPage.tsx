import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { BookOpen, Download, FolderDown, Loader2, UserRound, X } from "lucide-react";
import { bookIdFromHash } from "../../../core/library";
import { authorName, bookPeriod, formatBytes, sourceName } from "../../../core/openLibrary";
import { useAppStore, useModalLayer } from "../../../store/useAppStore";
import { useOpenLibrary } from "../../../store/openLibraryStore";
import { GeneratedCover } from "./GeneratedCover";
import { languageLabel, periodLabel } from "./labels";
import { OriginFields } from "./OriginFields";

/**
 * Keşfet'te kitap sayfası (LOM-103): ad, yazar, kategori, dil, dönem, kaynak, lisans ve boyut.
 * İndir (tek kitap) ya da rafta varsa "Rafta aç"; yazarın bütün eserleri ve kategorinin tamamı
 * toplu indirme onayına gider. Kapak yalnız üretilmiş kapaktır (uzak resim yok).
 */
export function DiscoverBookPage({ bookKey }: { bookKey: string }) {
  const { t, i18n } = useTranslation();
  const index = useOpenLibrary((s) => s.index);
  const queue = useOpenLibrary((s) => s.queue);
  const select = useOpenLibrary((s) => s.select);
  const downloadBook = useOpenLibrary((s) => s.downloadBook);
  const askDownload = useOpenLibrary((s) => s.askDownload);
  const setFilter = useOpenLibrary((s) => s.setFilter);
  const openReader = useAppStore((s) => s.libraryOpenReader);
  const book = index?.byKey.get(bookKey);
  const shelfId = book ? bookIdFromHash(book.file.sha256) : "";
  const onShelf = useAppStore((s) => !!shelfId && s.books.some((b) => b.id === shelfId));
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = () => select(null);
  useModalLayer();

  useEffect(() => {
    closeRef.current?.focus();
    // Üstte toplu indirme onayı açıksa Escape yalnız onu kapatır.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !useOpenLibrary.getState().plan && select(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);

  if (!index || !book) return null;
  const author = authorName(index, book);
  const cat = book.category ? index.categories.get(book.category) : undefined;
  const queued = queue?.items.find((i) => i.key === book.key);
  const inFlight = !!queued && queue?.status !== "done" && (queued.state === "pending" || queued.state === "downloading");
  const rows: [string, string][] = [];
  if (author) rows.push([t("library.discover.field.author"), author]);
  if (cat) rows.push([t("library.discover.field.category"), cat.path.join(" › ")]);
  rows.push([t("library.discover.field.language"), languageLabel(book.language, i18n.language, t)]);
  rows.push([t("library.discover.field.period"), periodLabel(bookPeriod(index, book), t)]);
  rows.push([t("library.discover.field.format"), book.format.toUpperCase()]);
  rows.push([t("library.discover.field.size"), formatBytes(book.file.size, i18n.language)]);

  return createPortal(
    <div className="lo-modal" onClick={close}>
      <div className="lo-disc-page" role="dialog" aria-modal="true" aria-labelledby="lo-disc-page-title" onClick={(e) => e.stopPropagation()} data-book-page>
        <button ref={closeRef} type="button" className="lo-lib-iconbtn lo-disc-page__close" onClick={close} aria-label={t("library.close")}>
          <X size={18} strokeWidth={2} />
        </button>
        <div className="lo-disc-page__cover">
          <GeneratedCover title={book.title} author={author} category={cat?.name} seed={book.key} />
        </div>
        <div className="lo-disc-page__body">
          <h2 id="lo-disc-page-title" className="lo-disc-page__title" dir="auto">
            {book.title}
          </h2>
          {author && (
            <div className="lo-disc-page__author" dir="auto">
              {author}
            </div>
          )}
          <div className="lo-disc-page__actions">
            {onShelf ? (
              <button type="button" className="lo-btn lo-btn--primary lo-disc-btn" onClick={() => (close(), openReader(shelfId))}>
                <BookOpen size={15} strokeWidth={2.2} aria-hidden />
                <span>{t("library.discover.openOnShelf")}</span>
              </button>
            ) : inFlight ? (
              <button type="button" className="lo-btn lo-disc-btn" disabled>
                <Loader2 size={15} strokeWidth={2.2} className="lo-spin" aria-hidden />
                <span>{t("library.discover.queued")}</span>
              </button>
            ) : (
              <button type="button" className="lo-btn lo-btn--primary lo-disc-btn" onClick={() => downloadBook(book.key)}>
                <Download size={15} strokeWidth={2.2} aria-hidden />
                <span>{t("library.discover.downloadSize", { size: formatBytes(book.file.size, i18n.language) })}</span>
              </button>
            )}
            {book.authorId && (
              <button type="button" className="lo-btn lo-disc-btn" onClick={() => askDownload({ kind: "author", authorId: book.authorId! })}>
                <FolderDown size={15} strokeWidth={2.2} aria-hidden />
                <span>{t("library.discover.downloadAuthor")}</span>
              </button>
            )}
            {book.category && (
              <button type="button" className="lo-btn lo-disc-btn" onClick={() => askDownload({ kind: "category", categoryId: book.category! })}>
                <FolderDown size={15} strokeWidth={2.2} aria-hidden />
                <span>{t("library.discover.downloadCategory")}</span>
              </button>
            )}
            {book.authorId && (
              <button type="button" className="lo-btn lo-disc-btn" onClick={() => (setFilter("authorId", book.authorId), close())}>
                <UserRound size={15} strokeWidth={2.2} aria-hidden />
                <span>{t("library.discover.authorBooks")}</span>
              </button>
            )}
          </div>
          <OriginFields source={sourceName(index, book)} license={book.license.name} evidenceUrl={book.license.evidenceUrl} rows={rows} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
