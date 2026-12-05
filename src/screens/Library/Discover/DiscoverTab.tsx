import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, ChevronLeft, ChevronRight, CloudDownload, FileSearch, FolderDown, Library, Loader2, RefreshCw, Search, X } from "lucide-react";
import {
  authorName,
  catalogFacets,
  categoryName,
  comparePeriods,
  isOnShelf,
  searchCatalog,
  type CatalogCategory,
  type CatalogFilters,
} from "../../../core/openLibrary";
import { useAppStore } from "../../../store/useAppStore";
import { useOpenLibrary } from "../../../store/openLibraryStore";
import { DiscoverBookPage } from "./DiscoverBookPage";
import { DownloadPlanDialog } from "./DownloadPlanDialog";
import { DownloadStrip } from "./DownloadStrip";
import { GeneratedCover } from "./GeneratedCover";
import { languageLabel, periodLabel } from "./labels";

const PAGE_SIZE = 40;
/** Metin içi arama yazmayı bekler (yalnız cihazdaki kitaplar; ağ yok). */
const TEXT_SEARCH_MS = 400;

/** Kategori ağacını girintili seçenek listesine çevir. */
function flatCategories(nodes: CatalogCategory[], depth = 0): { id: string; name: string; depth: number }[] {
  return nodes.flatMap((n) => [{ id: n.id, name: n.name, depth }, ...flatCategories(n.children ?? [], depth + 1)]);
}

/**
 * Keşfet sekmesi (LOM-103): açık kitaplıkta ad ve yazar araması; kategori, dil, dönem ve kaynak
 * süzgeçleri; sayfalı sonuçlar; indirilmiş kitapların metninde arama.
 *
 * Ağ kuralı (K1): açılışta yalnız `prepare` koşar (adres ayarlı mı + cihazdaki önbellek liste;
 * ikisi de ağsız). Liste yalnız "Listeyi getir"/"Yenile" ile, kitap yalnız "İndir" ya da toplu
 * onayla iner. Kapaklar üretilmiştir; uzak adresten resim yüklenmez.
 */
export function DiscoverTab() {
  const { t, i18n } = useTranslation();
  const status = useOpenLibrary((s) => s.status);
  const configured = useOpenLibrary((s) => s.configured);
  const error = useOpenLibrary((s) => s.error);
  const mirror = useOpenLibrary((s) => s.mirror);
  const index = useOpenLibrary((s) => s.index);
  const text = useOpenLibrary((s) => s.text);
  const filters = useOpenLibrary((s) => s.filters);
  const page = useOpenLibrary((s) => s.page);
  const selected = useOpenLibrary((s) => s.selected);
  const plan = useOpenLibrary((s) => s.plan);
  const textHits = useOpenLibrary((s) => s.textHits);
  const textBusy = useOpenLibrary((s) => s.textBusy);
  const prepare = useOpenLibrary((s) => s.prepare);
  const fetchCatalog = useOpenLibrary((s) => s.fetchCatalog);
  const setText = useOpenLibrary((s) => s.setText);
  const setFilter = useOpenLibrary((s) => s.setFilter);
  const clearFilters = useOpenLibrary((s) => s.clearFilters);
  const setPage = useOpenLibrary((s) => s.setPage);
  const select = useOpenLibrary((s) => s.select);
  const askDownload = useOpenLibrary((s) => s.askDownload);
  const searchTexts = useOpenLibrary((s) => s.searchTexts);
  const books = useAppStore((s) => s.books);
  const openReader = useAppStore((s) => s.libraryOpenReader);
  const jump = useAppStore((s) => s.libraryJump);
  const [draft, setDraft] = useState(text);

  // Ağsız hazırlık: adres sabiti ve önbellek liste. Liste getirme ya da indirme YOK.
  useEffect(() => {
    void prepare();
  }, [prepare]);

  // Yazarken arama (katalog bellekte; metin içi arama cihazdaki kitaplarda).
  useEffect(() => {
    if (draft === text) return;
    const h = setTimeout(() => setText(draft), 120);
    return () => clearTimeout(h);
  }, [draft, text, setText]);
  const downloadedCount = useMemo(() => books.filter((b) => b.origin?.kind === "open-library" && b.format === "epub").length, [books]);
  useEffect(() => {
    const h = setTimeout(() => void searchTexts(text), TEXT_SEARCH_MS);
    return () => clearTimeout(h);
  }, [text, downloadedCount, searchTexts]);

  const shelf = useMemo(() => new Set(books.map((b) => b.id)), [books]);
  const query = useMemo(() => ({ ...filters, text, page, pageSize: PAGE_SIZE }), [filters, text, page]);
  const result = useMemo(() => (index ? searchCatalog(index, query) : null), [index, query]);
  const facets = useMemo(() => (index ? catalogFacets(index, query) : null), [index, query]);
  const cats = useMemo(() => (index ? flatCategories(index.catalog.categories) : []), [index]);

  const busy = status === "loading";
  const fetchBtn = (
    <button type="button" className={"lo-btn lo-disc-btn" + (index ? "" : " lo-btn--primary")} onClick={() => void fetchCatalog()} disabled={busy}>
      {busy ? <Loader2 size={15} strokeWidth={2.2} className="lo-spin" aria-hidden /> : index ? <RefreshCw size={15} strokeWidth={2.2} aria-hidden /> : <CloudDownload size={15} strokeWidth={2.2} aria-hidden />}
      <span>{busy ? t("library.discover.fetching") : index ? t("library.discover.refresh") : t("library.discover.fetch")}</span>
    </button>
  );
  const notices = (
    <>
      {configured === false && (
        <div className="lo-hab-warn" role="status" data-unconfigured>
          <AlertTriangle size={15} strokeWidth={2} aria-hidden />
          <span>{t("library.discover.unconfigured")}</span>
        </div>
      )}
      {error && (
        <div className="lo-hab-warn" role="alert">
          <AlertTriangle size={15} strokeWidth={2} aria-hidden />
          <span>{t("library.discover.error", { detail: error })}</span>
        </div>
      )}
    </>
  );

  const select_ = (key: keyof CatalogFilters, label: string, options: { value: string; label: string; count?: number; depth?: number }[]) => (
    <label className="lo-disc-filter">
      <span className="lo-disc-filter__label">{label}</span>
      <select
        value={filters[key] ?? "*"}
        onChange={(e) => setFilter(key, e.target.value === "*" ? null : e.target.value)}
        data-filter={key}
      >
        <option value="*">{t("library.discover.filters.all")}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {" ".repeat((o.depth ?? 0) * 2)}
            {o.label}
            {o.count !== undefined ? ` (${o.count})` : ""}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="lo-disc" data-discover>
      <DownloadStrip />

      {!index ? (
        <div className="lo-lib-empty lo-disc-intro">
          <Library size={34} strokeWidth={1.5} aria-hidden />
          <h2>{t("library.discover.introTitle")}</h2>
          <p>{t("library.discover.intro")}</p>
          {notices}
          {fetchBtn}
        </div>
      ) : (
        <>
          <div className="lo-disc-bar">
            <div className="lo-disc-search">
              <Search size={15} strokeWidth={2} aria-hidden />
              <input
                type="search"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t("library.discover.searchPlaceholder")}
                aria-label={t("library.discover.searchPlaceholder")}
                dir="auto"
              />
              {draft && (
                <button type="button" className="lo-lib-iconbtn" onClick={() => setDraft("")} aria-label={t("library.discover.clearSearch")}>
                  <X size={14} strokeWidth={2} />
                </button>
              )}
            </div>
            {fetchBtn}
          </div>
          {notices}
          {mirror && <div className="lo-disc-note">{t("library.discover.mirror")}</div>}

          <div className="lo-disc-filters">
            {select_(
              "category",
              t("library.discover.filters.category"),
              cats.map((c) => ({ value: c.id, label: c.name, depth: c.depth, count: facets?.categories.get(c.id) ?? 0 })),
            )}
            {select_(
              "language",
              t("library.discover.filters.language"),
              [...(facets?.languages ?? new Map<string, number>())]
                .map(([code, count]) => ({ value: code, label: languageLabel(code, i18n.language, t), count }))
                .sort((a, b) => a.label.localeCompare(b.label, i18n.language)),
            )}
            {select_(
              "period",
              t("library.discover.filters.period"),
              [...(facets?.periods ?? new Map<string, number>())]
                .sort(([a], [b]) => comparePeriods(a, b))
                .map(([id, count]) => ({ value: id, label: periodLabel(id, t), count })),
            )}
            {select_(
              "source",
              t("library.discover.filters.source"),
              index.catalog.sources.map((s) => ({ value: s.id, label: s.name, count: facets?.sources.get(s.id) ?? 0 })),
            )}
          </div>

          {(filters.authorId || filters.category) && (
            <div className="lo-disc-chips">
              {filters.authorId && (
                <span className="lo-disc-chip">
                  <span dir="auto">{index.authors.get(filters.authorId)?.name ?? filters.authorId}</span>
                  <button type="button" onClick={() => setFilter("authorId", null)} aria-label={t("library.discover.filters.clear")}>
                    <X size={12} strokeWidth={2.2} />
                  </button>
                </span>
              )}
              {filters.authorId && (
                <button type="button" className="lo-btn lo-disc-btn" onClick={() => askDownload({ kind: "author", authorId: filters.authorId! })}>
                  <FolderDown size={14} strokeWidth={2.2} aria-hidden />
                  <span>{t("library.discover.downloadAuthor")}</span>
                </button>
              )}
              {filters.category && (
                <button type="button" className="lo-btn lo-disc-btn" onClick={() => askDownload({ kind: "category", categoryId: filters.category! })}>
                  <FolderDown size={14} strokeWidth={2.2} aria-hidden />
                  <span>{t("library.discover.downloadCategoryNamed", { name: index.categories.get(filters.category)?.name ?? "" })}</span>
                </button>
              )}
            </div>
          )}

          <div className="lo-disc-meta">
            <span>{t("library.discover.results", { count: result?.total ?? 0 })}</span>
            {Object.values(filters).some((v) => v != null) && (
              <button type="button" className="lo-disc-link" onClick={() => clearFilters()}>
                {t("library.discover.filters.clear")}
              </button>
            )}
          </div>

          {result && result.items.length === 0 ? (
            <div className="lo-lib-empty is-small">{t("library.discover.noResults")}</div>
          ) : (
            <div className="lo-lib-grid lo-disc-grid">
              {result?.items.map((b) => {
                const author = authorName(index, b);
                const here = isOnShelf(b, shelf);
                return (
                  <article key={b.key} className="lo-book lo-disc-card" data-key={b.key}>
                    <button type="button" className="lo-book__cover" onClick={() => select(b.key)} aria-label={t("library.discover.details", { name: b.title })}>
                      <GeneratedCover title={b.title} author={author} category={categoryName(index, b)} seed={b.key} />
                      {here && <span className="lo-disc-card__badge">{t("library.discover.onShelf")}</span>}
                    </button>
                    <div className="lo-book__meta">
                      <div className="lo-book__title" title={b.title} dir="auto">
                        {b.title}
                      </div>
                      {author && (
                        <div className="lo-book__author" dir="auto">
                          {author}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {result && result.pageCount > 1 && (
            <nav className="lo-disc-pager" aria-label={t("library.discover.pager")}>
              <button type="button" className="lo-lib-iconbtn" disabled={result.page <= 0} onClick={() => setPage(result.page - 1)} aria-label={t("library.discover.prev")}>
                <ChevronLeft size={16} strokeWidth={2} className="lo-mod__flip" />
              </button>
              <span>{t("library.discover.pageOf", { page: result.page + 1, pages: result.pageCount })}</span>
              <button
                type="button"
                className="lo-lib-iconbtn"
                disabled={result.page >= result.pageCount - 1}
                onClick={() => setPage(result.page + 1)}
                aria-label={t("library.discover.next")}
              >
                <ChevronRight size={16} strokeWidth={2} className="lo-mod__flip" />
              </button>
            </nav>
          )}
        </>
      )}

      {(textBusy || textHits.length > 0) && (
        <section className="lo-disc-texts" aria-label={t("library.discover.inTexts")}>
          <h3 className="lo-disc-texts__title">
            <FileSearch size={15} strokeWidth={2} aria-hidden />
            <span>{t("library.discover.inTexts")}</span>
            {textBusy && <Loader2 size={14} strokeWidth={2.2} className="lo-spin" aria-hidden />}
          </h3>
          {textHits.map((h) => (
            <button
              key={`${h.bookId}:${h.spine}:${h.start}`}
              type="button"
              className="lo-disc-hit"
              onClick={() => {
                openReader(h.bookId);
                jump({ position: { kind: "epub", spine: h.spine, href: "", offset: 0 } });
              }}
            >
              <span className="lo-disc-hit__where" dir="auto">
                {h.title}
                {h.label ? ` · ${h.label}` : ""}
              </span>
              <span className="lo-disc-hit__text" dir="auto">
                {h.before}
                <mark>{h.match}</mark>
                {h.after}
              </span>
            </button>
          ))}
        </section>
      )}

      {selected && <DiscoverBookPage bookKey={selected} />}
      {plan && <DownloadPlanDialog plan={plan} />}
    </div>
  );
}
