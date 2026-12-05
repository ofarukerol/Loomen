import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { formatBytes, type DownloadPlan } from "../../../core/openLibrary";
import { useModalLayer } from "../../../store/useAppStore";
import { useOpenLibrary } from "../../../store/openLibraryStore";

/**
 * Toplu indirme onayı (LOM-103, K5): başlamadan önce kaç kitap ineceği ve ne kadar yer kaplayacağı
 * söylenir; rafta zaten olan kitaplar ayrıca sayılır ve inmez. İndirme yalnız "İndirmeye başla" ile başlar.
 */
export function DownloadPlanDialog({ plan }: { plan: DownloadPlan }) {
  const { t, i18n } = useTranslation();
  const index = useOpenLibrary((s) => s.index);
  const close = useOpenLibrary((s) => s.closePlan);
  const start = useOpenLibrary((s) => s.startDownload);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useModalLayer();

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const target = plan.target;
  const title =
    target.kind === "author"
      ? t("library.discover.plan.titleAuthor", { name: index?.authors.get(target.authorId)?.name ?? "?" })
      : target.kind === "category"
        ? t("library.discover.plan.titleCategory", { name: index?.categories.get(target.categoryId)?.name ?? "?" })
        : (index?.byKey.get(target.key)?.title ?? t("library.discover.plan.title"));

  return createPortal(
    <div className="lo-modal" onClick={close}>
      <div
        className="lo-hab-confirm lo-disc-plan"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="lo-disc-plan-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="lo-disc-plan-title" className="lo-hab-confirm__title" dir="auto">
          {title}
        </h2>
        {plan.count > 0 ? (
          <p className="lo-hab-confirm__body" data-plan-size>
            {t("library.discover.plan.body", { count: plan.count, size: formatBytes(plan.totalBytes, i18n.language) })}
          </p>
        ) : (
          <p className="lo-hab-confirm__body">{t("library.discover.plan.empty")}</p>
        )}
        {plan.onShelf.length > 0 && <p className="lo-hab-confirm__body">{t("library.discover.plan.onShelf", { count: plan.onShelf.length })}</p>}
        <div className="lo-hab-confirm__actions">
          <button ref={cancelRef} type="button" className="lo-btn" onClick={close}>
            {t("library.discover.plan.cancel")}
          </button>
          {plan.count > 0 && (
            <button type="button" className="lo-btn lo-btn--primary lo-disc-btn" onClick={() => start(plan)}>
              <Download size={15} strokeWidth={2.2} aria-hidden />
              <span>{t("library.discover.plan.start")}</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
